import React, { useEffect, useRef, useState } from "react";
import { Terminal as TerminalIcon, Copy, Check, ArrowDown } from "lucide-react";

interface LogViewerProps {
  logs: string;
  status: string;
}

export const LogViewer: React.FC<LogViewerProps> = ({ logs, status }) => {
  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  // Auto scroll effect
  useEffect(() => {
    if (autoScroll && terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, autoScroll]);

  // Handle manual scroll check
  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    
    // Check if user is scrolled up from bottom
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 40;
    setAutoScroll(isAtBottom);
    setShowScrollBottomBtn(!isAtBottom);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(logs);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const scrollToBottom = () => {
    setAutoScroll(true);
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Helper to parse and colorize log lines
  const renderLogLines = () => {
    if (!logs) {
      return (
        <div className="text-textMuted/60 italic font-mono text-sm py-4">
          Waiting for deployment pipeline connection...
        </div>
      );
    }

    const lines = logs.split("\n");
    return lines.map((line, index) => {
      if (!line && index === lines.length - 1) return null;

      let lineClass = "text-textPrimary/95";
      const lowerLine = line.toLowerCase();

      if (lowerLine.includes("error") || lowerLine.includes("failed")) {
        lineClass = "text-error font-semibold";
      } else if (lowerLine.includes("success") || lowerLine.includes("succeeded") || lowerLine.includes("ready")) {
        lineClass = "text-success font-semibold";
      } else if (lowerLine.includes("[vercel build]")) {
        lineClass = "text-accentSoft text-accent";
      } else if (lowerLine.includes("warning")) {
        lineClass = "text-warning";
      } else if (lowerLine.includes("starting") || lowerLine.includes("complete")) {
        lineClass = "text-accentPurple font-medium";
      }

      return (
        <div key={index} className={`font-mono text-xs leading-5 py-0.5 whitespace-pre-wrap ${lineClass}`}>
          {line}
        </div>
      );
    });
  };

  return (
    <div className="flex flex-col h-full bg-surface border border-borderColor rounded-xl overflow-hidden shadow-2xl relative">
      {/* Terminal Title Bar */}
      <div className="h-11 px-5 border-b border-borderColor bg-surfaceSecondary/50 flex items-center justify-between z-10">
        <div className="flex items-center gap-2.5">
          <TerminalIcon className="w-4 h-4 text-accent" />
          <span className="text-xs font-semibold font-mono tracking-tight text-textMuted">build-terminal.log</span>
          <span className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded ${
            status === "Ready" ? "bg-success/15 text-success border border-success/20" :
            status === "Failed" ? "bg-error/15 text-error border border-error/20" :
            "bg-warning/15 text-warning border border-warning/20 pulse-state"
          }`}>
            {status}
          </span>
        </div>
        
        {/* Actions */}
        <button
          onClick={handleCopy}
          disabled={!logs}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md hover:bg-white/5 text-textMuted hover:text-textPrimary transition-all border border-transparent hover:border-borderColor text-xs disabled:opacity-50"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-success" />
              <span className="text-success">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy logs</span>
            </>
          )}
        </button>
      </div>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 p-5 overflow-y-auto bg-[#001D54] selection:bg-accent/30 selection:text-background"
      >
        <div className="flex flex-col min-h-full">
          {renderLogLines()}
          <div ref={terminalEndRef} />
        </div>
      </div>

      {/* Scroll to bottom floating action */}
      {showScrollBottomBtn && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-4 right-4 bg-accent text-background p-2.5 rounded-full shadow-lg hover:scale-105 transition-transform flex items-center justify-center border border-accent/20 z-10 cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
