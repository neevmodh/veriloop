import { useEffect, useRef } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { StreamLanguage } from "@codemirror/language";
import { verilog } from "@codemirror/legacy-modes/mode/verilog";
import { githubDark } from "@uiw/codemirror-theme-github";
import { EditorView } from "@codemirror/view";
import { MergeView } from "@codemirror/merge";
import { cn } from "@/lib/utils";

const langs = { python: () => python(), verilog: () => StreamLanguage.define(verilog), text: () => [] as never[] };

export function CodeEditor({ value, onChange, lang = "python", readOnly, height = "320px", className, placeholder }: {
  value: string; onChange?: (v: string) => void; lang?: keyof typeof langs; readOnly?: boolean; height?: string; className?: string; placeholder?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-line bg-[#0d0d12]", className)}>
      <CodeMirror
        value={value}
        height={height}
        theme={githubDark}
        extensions={[langs[lang](), EditorView.contentAttributes.of({ "aria-label": { python: "Python testbench", verilog: "Verilog design", text: "Behavioral specification" }[lang] })].flat()}
        readOnly={readOnly}
        editable={!readOnly}
        placeholder={placeholder}
        onChange={onChange}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: !readOnly }}
      />
    </div>
  );
}

/** Side-by-side diff of two testbench versions (real CodeMirror merge view). */
export function DiffView({ before, after }: { before: string; after: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const ext = [python(), githubDark, EditorView.editable.of(false), EditorView.lineWrapping];
    const mv = new MergeView({
      a: { doc: before, extensions: ext }, b: { doc: after, extensions: ext },
      parent: host.current, highlightChanges: true, gutter: true, collapseUnchanged: { margin: 2, minSize: 4 },
    });
    return () => mv.destroy();
  }, [before, after]);
  return <div ref={host} className="overflow-auto rounded-xl border border-line bg-[#0d0d12]" />;
}
