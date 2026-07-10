import { useState, memo } from "react";
import ReactMarkdown from "react-markdown";
import { Copy, Check } from "lucide-react";

const CodeBlock = ({ inline, className, children, ...props }: any) => {
  const [copied, setCopied] = useState(false);
  const text = String(children).replace(/\n$/, "");
  const lang = /language-(\w+)/.exec(className || "")?.[1];

  if (inline) {
    return <code className={className} {...props}>{children}</code>;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div className="relative group ml-2 my-3 rounded-[6px] border border-border bg-[hsl(var(--muted))]/40 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-muted/30">
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          {lang || "code"}
        </span>
        <button
          onClick={handleCopy}
          className="text-muted-foreground/60 hover:text-foreground transition-colors"
          title="Copy code"
        >
          {copied ? <Check size={12} className="text-[hsl(var(--success))]" /> : <Copy size={12} />}
        </button>
      </div>
      <pre className="!m-0 !p-3 overflow-x-auto bg-transparent">
        <code className={`${className || ""} text-[11.5px] font-mono leading-relaxed text-foreground/90`}>
          {text}
        </code>
      </pre>
    </div>
  );
};

interface ChatMarkdownProps {
  content: string;
  streaming?: boolean;
}

/**
 * Renders chat markdown with per-block reveal animation. The reveal animation
 * is keyed off block index — new blocks appended during streaming animate in
 * with a scale-origin transition (matches landing scroll-reveal).
 */
const ChatMarkdown = memo(({ content, streaming }: ChatMarkdownProps) => {
  return (
    <div className={`ai-chat-prose max-w-none ${streaming ? "ai-chat-streaming" : ""}`}>
      <ReactMarkdown
        components={{
          code: CodeBlock,
          p: ({ children }) => <p className="chat-reveal">{children}</p>,
          h1: ({ children }) => <h1 className="chat-reveal">{children}</h1>,
          h2: ({ children }) => <h2 className="chat-reveal">{children}</h2>,
          h3: ({ children }) => <h3 className="chat-reveal">{children}</h3>,
          ul: ({ children }) => <ul className="chat-reveal">{children}</ul>,
          ol: ({ children }) => <ol className="chat-reveal">{children}</ol>,
          blockquote: ({ children }) => <blockquote className="chat-reveal">{children}</blockquote>,
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

ChatMarkdown.displayName = "ChatMarkdown";

export default ChatMarkdown;