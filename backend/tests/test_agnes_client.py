import httpx
import pytest
from openai import RateLimitError

from backend.agnes import client as mod
from backend.agnes.client import AgnesClient, AgnesError


class _Resp:
    def __init__(self, text, finish="stop"):
        self.choices = [type("C", (), {"message": type("M", (), {"content": text})(), "finish_reason": finish})()]
        self.usage = type("U", (), {"prompt_tokens": 10, "completion_tokens": 5})()


def _rate_limit():
    req = httpx.Request("POST", "http://x")
    return RateLimitError("slow down", response=httpx.Response(429, request=req), body=None)


def make(monkeypatch, tmp_path, outcomes, **kw):
    monkeypatch.setattr(mod, "CACHE_DIR", tmp_path)
    c = AgnesClient(api_key="k", min_interval=0, sleep=lambda s: None, **kw)
    calls = iter(outcomes)
    seen_max = c.seen_max = []

    def create(**_):
        o = next(calls)
        if isinstance(o, Exception):
            raise o
        seen_max.append(_.get("max_tokens"))
        return _Resp(*o) if isinstance(o, tuple) else _Resp(o)

    c._client = type("S", (), {"chat": type("Ch", (), {"completions": type("Co", (), {"create": staticmethod(create)})()})()})()
    return c


def test_retries_on_429_then_succeeds(monkeypatch, tmp_path):
    c = make(monkeypatch, tmp_path, [_rate_limit(), _rate_limit(), "ok"])
    assert c.chat([{"role": "user", "content": "hi"}]) == "ok"
    assert c.ledger.rate_limited == 2 and c.ledger.retries == 2 and c.ledger.calls == 1
    assert c.ledger.prompt_tokens == 10


def test_gives_up_with_clear_error(monkeypatch, tmp_path):
    c = make(monkeypatch, tmp_path, [_rate_limit()] * 10, max_retries=2)
    with pytest.raises(AgnesError, match="unavailable after 3 attempts"):
        c.chat([{"role": "user", "content": "hi"}])
    assert c.ledger.failures == 1


def test_cache_hit_skips_api(monkeypatch, tmp_path):
    c = make(monkeypatch, tmp_path, ["first"])
    m = [{"role": "user", "content": "same"}]
    assert c.chat(m) == "first"
    assert c.chat(m) == "first"
    # a cache replay is still a logical call, billed with its original token usage
    assert c.ledger.cache_hits == 1 and c.ledger.calls == 2 and c.ledger.prompt_tokens == 20


def test_missing_key_is_clear(monkeypatch, tmp_path):
    monkeypatch.delenv("AGNES_API_KEY", raising=False)
    c = AgnesClient(api_key="", min_interval=0)
    with pytest.raises(AgnesError, match="AGNES_API_KEY"):
        c.chat([{"role": "user", "content": "hi"}])


def test_truncated_reasoning_reply_is_retried_with_more_tokens(monkeypatch, tmp_path):
    c = make(monkeypatch, tmp_path, [("```py", "length"), "full answer"])
    assert c.chat([{"role": "user", "content": "x"}], max_tokens=1000) == "full answer"
    assert c.seen_max == [1000, 2000]
    assert c.ledger.truncated == 1 and c.ledger.calls == 2  # the wasted call is still billed
