import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}
import { 
  BookOpen, 
  Image as ImageIcon, 
  FileText, 
  Settings, 
  CheckCircle, 
  Search, 
  PenTool, 
  Quote, 
  Sparkles, 
  Upload, 
  MessageSquare,
  ArrowRight,
  Download
} from 'lucide-react';

type Phase = 1 | 2;

interface ChunkData {
  id: string;
  module: string;
  topic: string;
  element: string;
  text: string;
  strategy?: 'A' | 'B' | 'C' | 'D';
  recommendedStrategy: 'A' | 'B' | 'C' | 'D';
}

export default function App() {
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio?.hasSelectedApiKey) {
        const has = await window.aistudio.hasSelectedApiKey();
        setHasKey(has);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    }
  };

  const [currentPhase, setCurrentPhase] = useState<Phase>(1);
  
  // Phase 1 State
  const [ocName, setOcName] = useState('');
  const [courseFile, setCourseFile] = useState<File | null>(null);
  const [storyArc, setStoryArc] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // Phase 2 State
  const [chunks, setChunks] = useState<ChunkData[]>([]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setCourseFile(e.target.files[0]);
    }
  };

  const handleAnalyze = async () => {
    if (!courseFile || !storyArc) {
      alert("Please provide a Curriculum Document and Story Arc.");
      return;
    }
    setIsAnalyzing(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.readAsDataURL(courseFile);
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: [
          {
            inlineData: {
              data: base64,
              mimeType: courseFile.type || 'application/pdf'
            }
          },
          {
            text: `Extract the OC (Occupational Certificate) Name from the attached Curriculum Document.
            Then, extract ALL Topic Elements from the attached Curriculum Document for the entire course.
            Do not skip any Topic Elements.
            
            Also consider this Story Arc for context:
            ${storyArc}
            
            For each Topic Element, provide the Module Number, Topic Number, the Topic Element description, and a detailed text context.
            Then recommend a visual strategy (A, B, C, or D).
            Goal distribution for strategies across the course:
            A (Google Search / Real-world): 10-30%
            B (Napkin AI / Flowcharts): 20-35%
            C (Gemini Pixar / Story scenes): 40-70%
            D (Expert Quote): 10-35%
            
            Option C and D must be the most frequent. Use D when you can find or create a suitable expert quote.
            `
          }
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ocName: { type: Type.STRING, description: "The name of the Occupational Certificate (OC) found in the document" },
              chunks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    module: { type: Type.STRING, description: "Module Number (e.g., KM01)" },
                    topic: { type: Type.STRING, description: "Topic Number (e.g., 01)" },
                    element: { type: Type.STRING, description: "The Topic Element" },
                    text: { type: Type.STRING, description: "Detailed text/content of the chunk for context" },
                    recommendedStrategy: { type: Type.STRING, description: "Recommend A, B, C, or D." }
                  },
                  required: ["module", "topic", "element", "text", "recommendedStrategy"]
                }
              }
            },
            required: ["ocName", "chunks"]
          }
        }
      });

      if (response.text) {
        const extracted = JSON.parse(response.text);
        setOcName(extracted.ocName || 'Unknown OC');
        const newChunks: ChunkData[] = extracted.chunks.map((c: any, i: number) => ({
          id: `${c.module}-${c.topic}-${Date.now()}-${i}`,
          module: c.module,
          topic: c.topic,
          element: c.element,
          text: c.text,
          recommendedStrategy: ['A','B','C','D'].includes(c.recommendedStrategy) ? c.recommendedStrategy : 'C'
        }));
        
        setChunks(newChunks);
        setCurrentPhase(2);
      }
    } catch (error) {
      console.error("Analysis failed:", error);
      alert("Failed to analyze curriculum. Check console.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleStrategySelect = (chunkId: string, strategy: 'A' | 'B' | 'C' | 'D') => {
    setChunks(chunks.map(c => c.id === chunkId ? { ...c, strategy } : c));
  };

  const getActualContent = (chunk: ChunkData, strategy: string) => {
    switch (strategy) {
      case 'A':
        return {
          type: 'Google Search Query',
          content: `South African ${chunk.element} real document example`
        };
      case 'B':
        return {
          type: 'Napkin AI Prompt',
          content: `Create a flowchart showing the process of: ${chunk.element}. Context from curriculum: ${chunk.text}`
        };
      case 'C':
        return {
          type: 'Gemini Pixar Prompt',
          content: `Ultra-realistic Pixar movie style, cinematic lighting, 8k, vibrant colors. South African corporate environment. Action: ${chunk.text}. Ensure SA context (e.g., ZAR currency, local signage if applicable). Aspect Ratio: 16:9.`
        };
      case 'D':
        return {
          type: 'Expert Quote Query & Banner Prompt',
          content: `Query: Find a real quote from a famous South African figure or industry expert relevant to: ${chunk.element}\nBanner Prompt: A photorealistic wide banner image of an industry expert in a professional setting, looking confident. Leave negative space on the left for a quote. Aspect Ratio: 32:9.`
        };
      default:
        return { type: '', content: '' };
    }
  };

  const handleExportAll = () => {
    const headers = ['OC Name', 'Module Number', 'Topic Number', 'Topic Element', 'Type of Content', 'Actual Content'];
    
    const rows = chunks.map(chunk => {
      const strategy = chunk.strategy || chunk.recommendedStrategy;
      const { type, content } = getActualContent(chunk, strategy);
      
      return [
        ocName,
        chunk.module,
        chunk.topic,
        chunk.element,
        type,
        content
      ].map(cell => {
        const cellStr = String(cell).replace(/"/g, '""');
        if (cellStr.includes('\t') || cellStr.includes('\n') || cellStr.includes('"')) {
          return `"${cellStr}"`;
        }
        return cellStr;
      }).join('\t');
    });
    
    const tsv = [headers.join('\t'), ...rows].join('\n');
    
    try {
      const blob = new Blob([tsv], { type: 'text/tab-separated-values' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${ocName.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'export'}_prompts.tsv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      navigator.clipboard.writeText(tsv).catch(() => {});
    } catch (err) {
      console.error("Failed to export", err);
      alert("Failed to export file. Please check console.");
    }
  };

  if (!hasKey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans">
        <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center max-w-md">
          <Sparkles className="w-12 h-12 text-indigo-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-800 mb-4">API Key Required</h2>
          <p className="text-slate-600 mb-6 text-sm">
            High-quality image generation requires a paid Google Cloud API key. Please select your key to continue.
            <br/><br/>
            <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline font-medium">View Billing Documentation</a>
          </p>
          <button 
            onClick={handleSelectKey}
            className="bg-indigo-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-indigo-700 transition-colors w-full"
          >
            Select API Key
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-3 text-white mb-1">
            <Sparkles className="w-6 h-6 text-indigo-400" />
            <h1 className="font-bold text-lg tracking-tight">QCTO Visual</h1>
          </div>
          <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Strategist Engine</p>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <button 
            onClick={() => setCurrentPhase(1)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${currentPhase === 1 ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <BookOpen className="w-5 h-5" />
            1. Curriculum Setup
          </button>
          <button 
            onClick={() => setCurrentPhase(2)}
            disabled={chunks.length === 0}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${currentPhase === 2 ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'} disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            <PenTool className="w-5 h-5" />
            2. Strategy Engine
          </button>
        </nav>
        
        <div className="p-4 text-xs text-slate-500 border-t border-slate-800">
          Dopamine Story Arc System v2.0
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="bg-white border-b border-slate-200 px-8 py-5 flex items-center justify-between shrink-0">
          <h2 className="text-xl font-semibold text-slate-800">
            {currentPhase === 1 && 'Phase 1: Curriculum Setup'}
            {currentPhase === 2 && 'Phase 2: Strategy Engine'}
          </h2>
          {currentPhase < 2 && (
            <button 
              onClick={() => setCurrentPhase((currentPhase + 1) as Phase)}
              disabled={chunks.length === 0}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Next Phase <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </header>

        <div className="flex-1 overflow-auto p-8">
          <div className="max-w-4xl mx-auto">
            
            {/* Phase 1: Setup */}
            {currentPhase === 1 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <h3 className="text-lg font-medium mb-4 flex items-center gap-2 text-slate-800">
                    <Upload className="w-5 h-5 text-indigo-500" /> Curriculum Document
                  </h3>
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 flex flex-col items-center justify-center text-center hover:bg-slate-50 transition-colors relative">
                    <input 
                      type="file" 
                      accept=".pdf,.docx,.txt" 
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <FileText className="w-8 h-8 text-slate-400 mb-2" />
                    {courseFile ? (
                      <p className="text-sm font-medium text-indigo-600">{courseFile.name}</p>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-slate-700">Click to upload or drag and drop</p>
                        <p className="text-xs text-slate-500 mt-1">PDF, DOCX, or TXT</p>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                  <h3 className="text-lg font-medium mb-4 flex items-center gap-2 text-slate-800">
                    <MessageSquare className="w-5 h-5 text-amber-500" /> Story Arc Context
                  </h3>
                  <textarea 
                    value={storyArc}
                    onChange={(e) => setStoryArc(e.target.value)}
                    placeholder="Paste the overarching story arc here. The AI will use this to contextualize the visual strategies..."
                    className="w-full h-32 p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none resize-none text-sm"
                  />
                </div>

                <div className="flex justify-end mt-4">
                  <button 
                    onClick={handleAnalyze}
                    disabled={isAnalyzing || !courseFile || !storyArc}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white px-8 py-3 rounded-lg font-medium transition-colors shadow-sm"
                  >
                    {isAnalyzing ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                    {isAnalyzing ? 'Analyzing Curriculum...' : 'Analyze Curriculum & Extract Topics'}
                  </button>
                </div>
              </div>
            )}

            {/* Phase 2: Strategy Engine */}
            {currentPhase === 2 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-800">
                      Strategy Engine
                    </h2>
                    <p className="text-slate-600 text-sm mt-1">Review and confirm visual strategies for {chunks.length} extracted Topic Elements.</p>
                  </div>
                  <button 
                    onClick={handleExportAll}
                    className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" /> Export All Prompts
                  </button>
                </div>

                {chunks.map((chunk) => {
                  const currentStrategy = chunk.strategy || chunk.recommendedStrategy;
                  
                  return (
                    <div key={chunk.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <span className="inline-block px-2 py-1 bg-slate-100 text-slate-500 font-mono text-xs rounded mb-2">
                            {chunk.module}_{chunk.topic}
                          </span>
                          <h3 className="text-lg font-bold text-slate-900">{chunk.element}</h3>
                        </div>
                      </div>
                      <p className="text-slate-600 text-sm mb-6 bg-slate-50 p-4 rounded-lg border border-slate-100">
                        {chunk.text}
                      </p>
                      
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <button 
                          onClick={() => handleStrategySelect(chunk.id, 'A')}
                          className={`p-3 rounded-lg border text-left transition-all relative ${currentStrategy === 'A' ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}
                        >
                          {chunk.recommendedStrategy === 'A' && <span className="absolute -top-2 -right-2 bg-amber-400 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">Recommended</span>}
                          <Search className={`w-5 h-5 mb-2 ${currentStrategy === 'A' ? 'text-blue-600' : 'text-slate-400'}`} />
                          <div className="font-semibold text-sm text-slate-800">A. Google Search</div>
                          <div className="text-xs text-slate-500 mt-1">Real-world docs/hardware</div>
                        </button>
                        
                        <button 
                          onClick={() => handleStrategySelect(chunk.id, 'B')}
                          className={`p-3 rounded-lg border text-left transition-all relative ${currentStrategy === 'B' ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : 'border-slate-200 hover:border-emerald-300 hover:bg-slate-50'}`}
                        >
                          {chunk.recommendedStrategy === 'B' && <span className="absolute -top-2 -right-2 bg-amber-400 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">Recommended</span>}
                          <PenTool className={`w-5 h-5 mb-2 ${currentStrategy === 'B' ? 'text-emerald-600' : 'text-slate-400'}`} />
                          <div className="font-semibold text-sm text-slate-800">B. Napkin AI</div>
                          <div className="text-xs text-slate-500 mt-1">Flowcharts & hierarchies</div>
                        </button>
                        
                        <button 
                          onClick={() => handleStrategySelect(chunk.id, 'C')}
                          className={`p-3 rounded-lg border text-left transition-all relative ${currentStrategy === 'C' ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500' : 'border-slate-200 hover:border-amber-300 hover:bg-slate-50'}`}
                        >
                          {chunk.recommendedStrategy === 'C' && <span className="absolute -top-2 -right-2 bg-amber-400 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">Recommended</span>}
                          <Sparkles className={`w-5 h-5 mb-2 ${currentStrategy === 'C' ? 'text-amber-600' : 'text-slate-400'}`} />
                          <div className="font-semibold text-sm text-slate-800">C. Gemini Pixar</div>
                          <div className="text-xs text-slate-500 mt-1">Story-driven scenes</div>
                        </button>
                        
                        <button 
                          onClick={() => handleStrategySelect(chunk.id, 'D')}
                          className={`p-3 rounded-lg border text-left transition-all relative ${currentStrategy === 'D' ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-500' : 'border-slate-200 hover:border-purple-300 hover:bg-slate-50'}`}
                        >
                          {chunk.recommendedStrategy === 'D' && <span className="absolute -top-2 -right-2 bg-amber-400 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">Recommended</span>}
                          <Quote className={`w-5 h-5 mb-2 ${currentStrategy === 'D' ? 'text-purple-600' : 'text-slate-400'}`} />
                          <div className="font-semibold text-sm text-slate-800">D. Expert Quote</div>
                          <div className="text-xs text-slate-500 mt-1">SME Insights banner</div>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}
