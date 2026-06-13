'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, Loader2, Sparkles, Database, Maximize2, Minimize2, MessageSquare, X } from 'lucide-react';

export default function Home() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [chatWidth, setChatWidth] = useState(30); // percentage
  const [isMinimized, setIsMinimized] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = { role: 'user', content: input };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMessages }),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let assistantMessage = { role: 'model', content: '' };

      setMessages((prev) => [...prev, assistantMessage]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        assistantMessage.content += chunk;

        // Check for agent actions
        const actionMatch = assistantMessage.content.match(/\[\[ACTION:([a-zA-Z0-9_]+)(?::([^\]]+))?\]\]/);
        if (actionMatch) {
          const action = actionMatch[1];
          const payload = actionMatch[2];
          // Remove tag from visible text
          assistantMessage.content = assistantMessage.content.replace(actionMatch[0], '');

          let actionData = null;
          if (payload) {
            try {
              actionData = JSON.parse(decodeURIComponent(payload));
            } catch (e) {
              console.error('Failed to parse agent payload', e);
            }
          }

          // Trigger iframe
          const iframe = document.querySelector('iframe');
          if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({ type: 'AGENT_ACTION', action: action, data: actionData }, '*');
          }
        }

        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...assistantMessage };
          return updated;
        });
      }
    } catch (error) {
      console.error('Chat Error:', error);
      setMessages((prev) => [
        ...prev,
        { role: 'model', content: 'Sorry, I encountered an error. Please check if your GEMINI_API_KEY is configured correctly.' }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestion = (text) => {
    setInput(text);
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes gradientBG {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}} />
      <div
        className="flex h-screen overflow-hidden"
        style={{
          background: 'linear-gradient(-45deg, #ff9a9e, #fecfef, #a18cd1, #fbc2eb)',
          backgroundSize: '400% 400%',
          animation: 'gradientBG 15s ease infinite'
        }}
      >

        {/* Left Area: Original SAP Migration Cockpit */}
        <div
          style={{ width: isMinimized ? '100%' : `${100 - chatWidth}%` }}
          className="h-full border-r border-slate-200 dark:border-slate-800 transition-all duration-300 relative"
        >
          <iframe
            src="/cockpit.html"
            className="w-full h-full border-none"
            title="SAP Migration Cockpit"
          />
          <button
            onClick={() => setChatWidth(chatWidth === 30 ? 50 : 30)}
            className="absolute top-4 right-4 bg-slate-800 text-white p-2 rounded-lg shadow-lg hover:bg-slate-700 transition-colors z-10"
            title="Toggle Split Layout"
          >
            {chatWidth === 30 ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Right Area: AI Chat Agent */}
        {!isMinimized ? (
          <div
            style={{ width: `${chatWidth}%` }}
            className="flex flex-col relative bg-white/40 backdrop-blur-2xl shadow-xl z-20 transition-all duration-300 border-l border-white/50"
          >
            <header className="h-16 flex items-center justify-between px-4 border-b border-white/40 bg-white/30 shrink-0">
              <div className="flex items-center">
                <Database className="w-5 h-5 text-indigo-600 mr-2" />
                <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  SAP Agent
                </h2>
              </div>
              <button
                onClick={() => setIsMinimized(true)}
                className="p-1 hover:bg-white/50 rounded-md transition-colors text-slate-700"
                title="Minimize Agent"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 scroll-smooth bg-transparent">
              <div className="space-y-4 pb-20">
                <AnimatePresence>
                  {messages.length === 0 ? (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-col items-center justify-center h-full mt-10 text-center space-y-4"
                    >
                      <div className="w-12 h-12 bg-white/60 rounded-full flex items-center justify-center shadow-sm">
                        <Bot className="w-6 h-6 text-indigo-600" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-slate-800 mb-1">Cost Center Expert</h2>
                        <p className="text-slate-600 text-xs max-w-[200px] mx-auto">Ask me about CSKS fields, validations, or auto-fix rules.</p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 mt-4 w-full px-2">
                        {[
                          "What happens if RESP_PERSON is blank?",
                          "List required fields for CSKS."
                        ].map((suggestion, i) => (
                          <button
                            key={i}
                            onClick={() => handleSuggestion(suggestion)}
                            className="text-left p-3 rounded-lg border border-white/50 bg-white/40 hover:bg-white/60 hover:shadow-md transition-all text-xs text-slate-700"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  ) : (
                    messages.map((m, i) => (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={i}
                        className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        {m.role === 'model' && (
                          <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0 mt-1 border border-blue-200 dark:border-blue-800">
                            <Bot className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          </div>
                        )}

                        <div className={`max-w-[85%] rounded-2xl p-4 ${m.role === 'user'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'bg-white/60 backdrop-blur-md border border-white/40 text-slate-800 shadow-sm'
                          }`}>
                          <div dangerouslySetInnerHTML={{
                            __html: m.content
                              .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                              .replace(/\*(.*?)\*/g, '<em>$1</em>')
                              .replace(/\n\n/g, '<br/><br/>')
                              .replace(/\n- /g, '<br/>• ')
                              .replace(/^- /g, '• ')
                          }} />
                        </div>

                        {m.role === 'user' && (
                          <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 mt-1">
                            <User className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                          </div>
                        )}
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
                {isLoading && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3 justify-start">
                    <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0 mt-1">
                      <Bot className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="bg-white/60 backdrop-blur-md border border-white/50 rounded-xl px-4 py-3 shadow-sm flex items-center gap-2">
                      <Loader2 className="w-3 h-3 animate-spin text-blue-500" />
                      <span className="text-xs text-slate-500">Analyzing...</span>
                    </div>
                  </motion.div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Input Area */}
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-white/40 backdrop-blur-xl border-t border-white/50">
              <form
                onSubmit={handleSubmit}
                className="flex items-end gap-2 bg-white/60 border border-white/50 rounded-xl p-2 shadow-sm focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-transparent transition-all"
              >
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                  placeholder="Ask the SAP Agent..."
                  className="w-full max-h-32 min-h-[44px] bg-transparent border-none focus:ring-0 resize-none py-3 px-2 text-sm text-slate-800 placeholder-slate-500"
                  rows={1}
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  className="bg-indigo-600 text-white p-3 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 shadow-sm"
                >
                  <Send className="w-3 h-3" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsMinimized(false)}
            className="absolute bottom-6 right-6 bg-indigo-600 text-white p-4 rounded-full shadow-2xl hover:bg-indigo-700 transition-all z-50 flex items-center gap-2 hover:scale-105"
            title="Open SAP Agent"
          >
            <MessageSquare className="w-6 h-6" />
          </button>
        )}
      </div>
    </>
  );
}
