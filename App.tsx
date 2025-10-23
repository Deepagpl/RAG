import React, { useState, useRef, useEffect, useCallback } from 'react';
import { DocumentChunk, Message } from './types';
import { chunkText, retrieveRelevantChunks } from './services/ragService';
import { generateAnswer } from './services/geminiService';
import { UploadIcon, SendIcon, FileIcon, CloseIcon } from './components/Icons';

const App: React.FC = () => {
  const [documentChunks, setDocumentChunks] = useState<DocumentChunk[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    // Fix: Explicitly type `file` as `File` to resolve typing errors where properties like `.type` and `.name` were not found.
    const validFiles = Array.from(files).filter((file: File) => file.type === 'text/plain');
    
    if (validFiles.length === 0) {
        setError('Only .txt files are supported. Please select at least one valid .txt file.');
        return;
    }
    
    setError(null);

    // FIX: Explicitly type the 'file' parameter as 'File' to resolve type errors.
    const readPromises = validFiles.map((file: File) => 
      new Promise<{ text: string; name: string }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = e.target?.result as string;
          if (text) {
            resolve({ text, name: file.name });
          } else {
            reject(new Error(`Failed to read file ${file.name}`));
          }
        };
        reader.onerror = () => reject(new Error(`Error reading file ${file.name}`));
        reader.readAsText(file);
      })
    );

    Promise.all(readPromises)
      .then(results => {
        const allChunks = results.flatMap(result => chunkText(result.text, result.name));
        const allFileNames = results.map(result => result.name);
        
        setDocumentChunks(allChunks);
        setFileNames(allFileNames);
        setMessages([]);
      })
      .catch(err => {
        console.error(err);
        setError('An error occurred while reading one or more files.');
      });
  };

  const handleSendMessage = useCallback(async () => {
    if (!userInput.trim() || isLoading || documentChunks.length === 0) return;
  
    const userMessage: Message = { id: Date.now().toString(), role: 'user', text: userInput };
    setMessages(prev => [...prev, userMessage]);
    setUserInput('');
    setIsLoading(true);
  
    try {
      const relevantChunks = retrieveRelevantChunks(userInput, documentChunks, 5);
      const context = relevantChunks.map(c => c.content).join('\n---\n');
      
      const answer = await generateAnswer(context, userInput);
  
      const modelMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: answer,
        sources: relevantChunks,
      };
      setMessages(prev => [...prev, modelMessage]);
    } catch (err) {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: 'An error occurred while processing your request. Please check the console for details.',
      };
      setMessages(prev => [...prev, errorMessage]);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [userInput, isLoading, documentChunks]);
  

  const handleReset = () => {
    setDocumentChunks([]);
    setFileNames([]);
    setMessages([]);
    setUserInput('');
    setError(null);
    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  const WelcomeScreen = () => (
    <div className="flex flex-col items-center justify-center h-full text-center p-8 bg-gray-800 rounded-lg">
      <h1 className="text-4xl font-bold text-cyan-400 mb-4">Gemini RAG Assistant</h1>
      <p className="text-gray-300 mb-8 max-w-lg">
        Upload one or more documents to begin. Ask questions about their content and get answers powered by Gemini, grounded in your provided text.
      </p>
      <button
        onClick={() => fileInputRef.current?.click()}
        className="flex items-center gap-3 px-6 py-3 bg-cyan-600 text-white font-semibold rounded-lg shadow-md hover:bg-cyan-700 transition-colors duration-300"
      >
        <UploadIcon className="w-6 h-6" />
        Upload .txt Document(s)
      </button>
       <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept=".txt"
            multiple
        />
        {error && <p className="text-red-400 mt-4">{error}</p>}
    </div>
  );

  const ChatView = () => (
    <div className="flex flex-col h-full bg-gray-800 rounded-lg overflow-hidden">
        {/* Header */}
        <div className="bg-gray-900/50 p-4 flex justify-between items-center border-b border-gray-700">
            <div className="flex items-center gap-3">
                <FileIcon className="w-6 h-6 text-cyan-400"/>
                <span className="font-semibold text-gray-200">{fileNames.length} document{fileNames.length !== 1 ? 's' : ''} loaded</span>
            </div>
            <button onClick={handleReset} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-red-600/80 text-white rounded-md hover:bg-red-500 transition-colors">
                <CloseIcon className="w-4 h-4" />
                Start Over
            </button>
        </div>
        
        {/* Chat Messages */}
        <div ref={chatContainerRef} className="flex-1 p-6 overflow-y-auto space-y-6">
            {messages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'model' && <div className="w-8 h-8 rounded-full bg-cyan-600 flex-shrink-0"></div>}
                    <div className={`max-w-xl p-4 rounded-lg shadow ${msg.role === 'user' ? 'bg-gray-700' : 'bg-gray-700/50'}`}>
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                        {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-4 border-t border-gray-600 pt-3">
                                <h3 className="text-sm font-semibold text-cyan-400 mb-2">Sources:</h3>
                                <div className="space-y-2 max-h-40 overflow-y-auto">
                                    {msg.sources.map(source => (
                                        <div key={source.id} className="p-2 bg-gray-800/60 rounded-md text-xs text-gray-400" title={source.content}>
                                            <p className="font-semibold text-gray-300 text-xs mb-1">{source.source}</p>
                                            <p className="truncate">{source.content}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            ))}
            {isLoading && (
                 <div className="flex gap-3 justify-start">
                    <div className="w-8 h-8 rounded-full bg-cyan-600 flex-shrink-0 animate-pulse"></div>
                    <div className="max-w-xl p-4 rounded-lg shadow bg-gray-700/50">
                        <div className="flex items-center space-x-2">
                           <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse [animation-delay:-0.3s]"></div>
                           <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse [animation-delay:-0.15s]"></div>
                           <div className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse"></div>
                        </div>
                    </div>
                </div>
            )}
        </div>
        
        {/* Input Form */}
        <div className="p-4 border-t border-gray-700">
            <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="flex items-center gap-3">
                <input
                    type="text"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    placeholder="Ask a question about your documents..."
                    className="flex-1 p-3 bg-gray-700 rounded-lg focus:ring-2 focus:ring-cyan-500 focus:outline-none transition"
                    disabled={isLoading}
                />
                <button
                    type="submit"
                    className="p-3 bg-cyan-600 rounded-lg text-white hover:bg-cyan-700 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
                    disabled={isLoading || !userInput.trim()}
                >
                    <SendIcon className="w-6 h-6"/>
                </button>
            </form>
        </div>
    </div>
  );

  return (
    <main className="w-full h-screen p-4 md:p-8 flex items-center justify-center bg-gray-900">
        <div className="w-full max-w-4xl h-[90vh] mx-auto">
            {fileNames.length > 0 ? <ChatView /> : <WelcomeScreen />}
        </div>
    </main>
  );
};

export default App;
