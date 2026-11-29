"""Agnes AI client: OpenAI-compatible, with bounded retries, a usage ledger and a disk cache.

Design constraints from the brief: handle HTTP 429 / temporary failures with bounded retries,
backoff and a clear failure state; keep keys in protected local config; report retries/failures.
"""
from __future__ import annotations

import hashlib
import json
import os
import random
import time
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv
from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI, RateLimitError

load_dotenv()

CACHE_DIR = Path(os.environ.get("VERILOOP_CACHE", ".cache/agnes"))


class AgnesError(RuntimeError):
    """Clear, user-presentable failure (missing key, retries exhausted, bad response)."""


@dataclass
class Ledger:
    """Everything the evaluation needs: calls, tokens, retries, failures, latency."""

    calls: int = 0
    cache_hits: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    retries: int = 0
    rate_limited: int = 0
    failures: int = 0
    truncated: int = 0
    reasoning_tokens: int = 0
    seconds: float = 0.0
    events: list[dict] = field(default_factory=list)

    def cost_usd(self, in_per_m: float, out_per_m: float) -> float:
        return self.prompt_tokens / 1e6 * in_per_m + self.completion_tokens / 1e6 * out_per_m

    def as_dict(self) -> dict:
        d = {k: v for k, v in self.__dict__.items() if k != "events"}
        d["events"] = len(self.events)
        return d


class AgnesClient:
    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        model: str | None = None,
        max_retries: int = 5,
        min_interval: float | None = None,
        use_cache: bool = True,
        sleep=time.sleep,
    ):
        self.api_key = api_key or os.environ.get("AGNES_API_KEY", "")
        self.base_url = base_url or os.environ.get("AGNES_BASE_URL", "https://apihub.agnes-ai.com/v1")
        self.model = model or os.environ.get("AGNES_MODEL", "agnes-2.5-flash")
        self.max_retries = max_retries
        # Free tier is ~10 text RPM and dynamic: space calls out proactively.
        self.min_interval = (
            float(os.environ.get("AGNES_MIN_INTERVAL", "6.0")) if min_interval is None else min_interval
        )
        self.use_cache = use_cache
        self._sleep = sleep
        self._last_call = 0.0
        self.ledger = Ledger()
        self._client: OpenAI | None = None

    def _sdk(self) -> OpenAI:
        if not self.api_key:
            raise AgnesError("AGNES_API_KEY is not set. Copy .env.example to .env and add your key.")
        if self._client is None:
            # Reasoning-model calls with a large token budget can legitimately run several minutes.
            timeout = float(os.environ.get("AGNES_TIMEOUT", "360"))
            self._client = OpenAI(api_key=self.api_key, base_url=self.base_url, timeout=timeout, max_retries=0)
        return self._client

    def _key(self, messages: list[dict], temperature: float) -> str:
        blob = json.dumps([self.model, temperature, messages], sort_keys=True)
        return hashlib.sha256(blob.encode()).hexdigest()

    def chat(self, messages: list[dict], temperature: float = 0.2, max_tokens: int = 8000, tag: str = "") -> str:
        """Return the assistant text. Raises AgnesError with a clear message on failure."""
        key = self._key(messages, temperature)
        cache_file = CACHE_DIR / f"{key}.json"
        if self.use_cache and cache_file.exists():
            # A replay still counts as a logical call with its original token usage, so per-run cost
            # reflects what a cold run would spend (only wall-clock `seconds` is not replayed).
            hit = json.loads(cache_file.read_text())
            u = hit.get("usage", {})
            self.ledger.calls += 1
            self.ledger.cache_hits += 1
            self.ledger.prompt_tokens += u.get("prompt", 0)
            self.ledger.completion_tokens += u.get("completion", 0)
            self.ledger.reasoning_tokens += u.get("reasoning", 0)
            return hit["text"]

        sdk = self._sdk()
        last_err: Exception | None = None
        for attempt in range(self.max_retries + 1):
            wait = self.min_interval - (time.monotonic() - self._last_call)
            if wait > 0:
                self._sleep(wait)
            started = time.monotonic()
            try:
                self._last_call = time.monotonic()
                resp = sdk.chat.completions.create(
                    model=self.model, messages=messages, temperature=temperature, max_tokens=max_tokens
                )
                choice = resp.choices[0]
                text = choice.message.content or ""
                usage = getattr(resp, "usage", None)
                self.ledger.calls += 1
                self.ledger.seconds += time.monotonic() - started
                used = {"prompt": 0, "completion": 0, "reasoning": 0}
                if usage:
                    d = getattr(usage, "completion_tokens_details", None)
                    used = {"prompt": usage.prompt_tokens or 0, "completion": usage.completion_tokens or 0,
                            "reasoning": (getattr(d, "reasoning_tokens", 0) or 0) if d else 0}
                    self.ledger.prompt_tokens += used["prompt"]
                    self.ledger.completion_tokens += used["completion"]
                    self.ledger.reasoning_tokens += used["reasoning"]
                if choice.finish_reason == "length":
                    # Reasoning models spend tokens thinking; a cut-off reply would be a truncated code block.
                    self.ledger.truncated += 1
                    if max_tokens < 32000:
                        max_tokens = min(32000, max_tokens * 2)
                        self.ledger.events.append({"tag": tag, "attempt": attempt, "ok": False, "err": "truncated"})
                        continue
                    raise AgnesError("Agnes reply was cut off at the maximum length even after raising the limit.")
                if not text.strip():
                    raise AgnesError("Agnes returned an empty response.")
                self.ledger.events.append({"tag": tag, "attempt": attempt, "ok": True})
                if self.use_cache:
                    CACHE_DIR.mkdir(parents=True, exist_ok=True)
                    cache_file.write_text(json.dumps({"text": text, "usage": used}))
                return text
            except RateLimitError as e:
                last_err = e
                self.ledger.rate_limited += 1
            except (APIConnectionError, APITimeoutError) as e:
                last_err = e
            except APIStatusError as e:
                if e.status_code in (401, 403):
                    self.ledger.failures += 1
                    raise AgnesError(f"Agnes rejected the API key (HTTP {e.status_code}). Check AGNES_API_KEY.") from e
                if e.status_code < 500 and e.status_code != 408:
                    self.ledger.failures += 1
                    raise AgnesError(f"Agnes request failed (HTTP {e.status_code}): {e.message}") from e
                last_err = e
            self.ledger.retries += 1
            self.ledger.events.append({"tag": tag, "attempt": attempt, "ok": False, "err": type(last_err).__name__})
            if attempt < self.max_retries:
                self._sleep(min(60.0, 2.0 ** (attempt + 1)) + random.uniform(0, 1.0))
        self.ledger.failures += 1
        raise AgnesError(
            f"Agnes unavailable after {self.max_retries + 1} attempts ({type(last_err).__name__}). "
            "Try again shortly; the free tier is rate limited."
        ) from last_err
