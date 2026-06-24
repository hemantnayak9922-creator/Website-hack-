import React, { useState, useEffect } from "react";
import { 
  motion, 
  AnimatePresence 
} from "motion/react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts";
import { 
  Search, 
  Globe, 
  Shield, 
  ShieldAlert, 
  ShieldCheck, 
  ShieldAlert as ShieldWarning, 
  ArrowRight, 
  BookOpen, 
  Database, 
  History, 
  FileText, 
  ExternalLink, 
  CheckCircle2, 
  Loader2, 
  Sparkles, 
  Download, 
  Plus, 
  Trash2, 
  ArrowLeft, 
  Filter, 
  AlertCircle, 
  ChevronRight, 
  Bookmark, 
  BookmarkCheck,
  FileSpreadsheet,
  RefreshCw,
  Lightbulb,
  Info,
  Upload
} from "lucide-react";

// Types
interface LinkItem {
  text: string;
  url: string;
  isExternal: boolean;
}

interface HeadingItem {
  type: string;
  text: string;
}

interface AdminPathResult {
  path: string;
  url: string;
  status: number;
  statusText: string;
  level: "exposed" | "protected" | "missing" | "redirect";
}

interface AiAnalysis {
  category: string;
  summary: string;
  keyTopics: string[];
  academicValue: string;
  suggestedQueries: string[];
  recommendedNextSteps: string[];
}

interface LibraryItem {
  id: string;
  url: string;
  title: string;
  description: string;
  domain: string;
  timestamp: string;
  links: LinkItem[];
  headings: HeadingItem[];
  adminPaths: AdminPathResult[];
  aiAnalysis: AiAnalysis | null;
}

export default function App() {
  const [urlInput, setUrlInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  
  // Scraped Data State
  const [scrapedData, setScrapedData] = useState<{
    title: string;
    description: string;
    headings: HeadingItem[];
    links: LinkItem[];
    url: string;
    domain: string;
  } | null>(null);

  const [adminPaths, setAdminPaths] = useState<AdminPathResult[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysis | null>(null);
  
  // Library Database (localStorage)
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [selectedLibraryItem, setSelectedLibraryItem] = useState<LibraryItem | null>(null);
  const [activeTab, setActiveTab] = useState<"scan" | "library">("scan");
  
  // Filters & Searches
  const [searchQuery, setSearchQuery] = useState("");
  const [linkFilter, setLinkFilter] = useState<"all" | "internal" | "external">("all");
  const [librarySearchQuery, setLibrarySearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");

  // Load Library from LocalStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("eduspider_library");
      if (stored) {
        setLibrary(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load local storage library", e);
    }
  }, []);

  // Save to LocalStorage helper
  const saveLibrary = (newLib: LibraryItem[]) => {
    setLibrary(newLib);
    try {
      localStorage.setItem("eduspider_library", JSON.stringify(newLib));
    } catch (e) {
      console.error("Failed to save to local storage", e);
    }
  };

  // Run crawling steps progress animation
  const startLoadingSteps = () => {
    setLoadingStep(0);
    const intervals = [1000, 2000, 3500, 5000];
    intervals.forEach((time, index) => {
      setTimeout(() => {
        setLoadingStep((prev) => Math.max(prev, index + 1));
      }, time);
    });
  };

  // Scrape & scan a website URL
  const handleScrapeAndScan = async (targetUrl: string) => {
    if (!targetUrl.trim()) return;
    
    setIsLoading(true);
    setLoadingError(null);
    setScrapedData(null);
    setAdminPaths([]);
    setAiAnalysis(null);
    startLoadingSteps();

    try {
      // Step 1: Scrape & Extract standard links
      const scrapeRes = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl })
      });

      if (!scrapeRes.ok) {
        const errJson = await scrapeRes.json();
        throw new Error(errJson.error || `Scraping failed with status ${scrapeRes.status}`);
      }

      const rawData = await scrapeRes.json();
      setScrapedData(rawData);
      setLoadingStep(2); // Completed scraping

      // Step 2: Concurrently fetch Admin exposure details
      const adminPromise = fetch("/api/scan-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl })
      }).then(res => res.ok ? res.json() : { results: [] });

      // Step 3: Concurrently prompt Gemini to analyze
      const aiPromise = fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rawData)
      }).then(res => res.ok ? res.json() : null);

      // Wait for both scans
      const [adminData, generatedAiAnalysis] = await Promise.all([adminPromise, aiPromise]);
      
      setAdminPaths(adminData.results || []);
      setAiAnalysis(generatedAiAnalysis);
      setLoadingStep(4); // Fully completed scan

      // Auto-save to Library index database
      const newLibItem: LibraryItem = {
        id: Math.random().toString(36).substring(2, 9),
        url: rawData.url,
        title: rawData.title,
        description: rawData.description,
        domain: rawData.domain,
        timestamp: new Date().toLocaleString(),
        links: rawData.links,
        headings: rawData.headings,
        adminPaths: adminData.results || [],
        aiAnalysis: generatedAiAnalysis
      };

      const existsIndex = library.findIndex(item => item.domain === rawData.domain);
      let updatedLib = [...library];
      if (existsIndex > -1) {
        // Replace with updated scan
        updatedLib[existsIndex] = newLibItem;
      } else {
        // Prepend to top
        updatedLib = [newLibItem, ...updatedLib];
      }
      saveLibrary(updatedLib);

    } catch (err: any) {
      console.error(err);
      setLoadingError(err.message || "Something went wrong while indexing this website. Please verify the URL and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Sample sites for education
  const PRESET_SITES = [
    { name: "Demo Lab Target (Exposed Portals)", url: "http://demo-lab.local" },
    { name: "Wikipedia (Open Ed)", url: "https://en.wikipedia.org/wiki/Open_educational_resources" },
    { name: "Project Gutenberg", url: "https://www.gutenberg.org" },
    { name: "Internet Archive", url: "https://archive.org" },
    { name: "MIT OpenCourseWare", url: "https://ocw.mit.edu" }
  ];

  // Expose statistics
  const totalExposedCount = adminPaths.filter(p => p.level === "exposed").length;
  const totalProtectedCount = adminPaths.filter(p => p.level === "protected").length;

  // Filter links logic
  const filteredLinks = scrapedData?.links.filter(link => {
    const matchesSearch = link.text.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          link.url.toLowerCase().includes(searchQuery.toLowerCase());
    if (linkFilter === "external") return matchesSearch && link.isExternal;
    if (linkFilter === "internal") return matchesSearch && !link.isExternal;
    return matchesSearch;
  }) || [];

  // Filter library logic
  const filteredLibrary = library.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(librarySearchQuery.toLowerCase()) || 
                          item.domain.toLowerCase().includes(librarySearchQuery.toLowerCase()) ||
                          item.url.toLowerCase().includes(librarySearchQuery.toLowerCase());
    
    const itemCategory = item.aiAnalysis?.category || "General Education";
    const matchesCategory = categoryFilter === "All" || itemCategory === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  // Extract unique categories in our library for filter options
  const libraryCategories = ["All", ...Array.from(new Set(library.map(item => item.aiAnalysis?.category || "General Education")))];

  // Export to CSV helper
  const handleExportCSV = (item: LibraryItem) => {
    let csvContent = "Type,Anchor Text,Absolute Target URL\n";
    item.links.forEach(l => {
      const escapedText = l.text.replace(/"/g, '""');
      const escapedUrl = l.url.replace(/"/g, '""');
      csvContent += `${l.isExternal ? "External" : "Internal"},"${escapedText}","${escapedUrl}"\n`;
    });
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `eduspider_links_${item.domain}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Entire Library to JSON
  const handleExportLibraryJSON = () => {
    if (library.length === 0) {
      alert("No research archives found to export. Try scanning a few websites first!");
      return;
    }
    const dataStr = JSON.stringify(library, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", url);
    downloadAnchor.setAttribute("download", `eduspider_full_backup_${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    URL.revokeObjectURL(url);
  };

  // Export Entire Library Index Summary to CSV
  const handleExportLibraryCSV = () => {
    if (library.length === 0) {
      alert("No research archives found to export. Try scanning a few websites first!");
      return;
    }
    let csvContent = "ID,Title,Domain,URL,Category,Total Mapped Links,Exposed Admin Paths,Scanned Timestamp,Academic Value\n";
    
    library.forEach((item) => {
      const escapedTitle = (item.title || "").replace(/"/g, '""');
      const escapedDomain = (item.domain || "").replace(/"/g, '""');
      const escapedUrl = (item.url || "").replace(/"/g, '""');
      const escapedCategory = (item.aiAnalysis?.category || "General Education").replace(/"/g, '""');
      const exposedCount = item.adminPaths ? item.adminPaths.filter(p => p.level === "exposed").length : 0;
      const escapedValue = (item.aiAnalysis?.academicValue || "N/A").replace(/"/g, '""');
      
      csvContent += `"${item.id}","${escapedTitle}","${escapedDomain}","${escapedUrl}","${escapedCategory}",${item.links.length},${exposedCount},"${item.timestamp}","${escapedValue}"\n`;
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `eduspider_full_index_summary_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Import Library JSON Backup
  const handleImportLibraryJSON = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    const files = event.target.files;
    if (!files || files.length === 0) return;

    fileReader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        if (!Array.isArray(parsed)) {
          alert("Invalid backup file format. Expected a JSON list array.");
          return;
        }

        // Validate basic items
        const isValid = parsed.every(item => item && typeof item === "object" && "domain" in item && "links" in item);
        if (!isValid) {
          alert("Invalid backup file schema. Some items are missing critical scraper attributes.");
          return;
        }

        // Merge logic: Combine and resolve duplicates by domain favoring the newer timestamp/item
        const mergedMap = new Map<string, LibraryItem>();
        // Add existing items first
        library.forEach(item => mergedMap.set(item.domain, item));
        // Add imported items (overwrite duplicates)
        parsed.forEach(item => mergedMap.set(item.domain, item));

        const updatedLib = Array.from(mergedMap.values());
        saveLibrary(updatedLib);
        alert(`Successfully imported and merged ${parsed.length} scholarly research archive(s). Your library database now contains ${updatedLib.length} total portals.`);
      } catch (err) {
        console.error("Error reading JSON import:", err);
        alert("Failed to parse JSON file. Ensure it is a valid, unmodified backup file.");
      }
    };
    fileReader.readAsText(files[0]);
    // Reset file input value so same file can be uploaded again
    event.target.value = "";
  };

  const handleDeleteLibraryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = library.filter(item => item.id !== id);
    saveLibrary(updated);
    if (selectedLibraryItem?.id === id) {
      setSelectedLibraryItem(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-teal-500 selection:text-slate-900">
      
      {/* Dynamic Background Grid Pattern */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />

      {/* Modern High-End Top Navigation Header */}
      <header className="relative border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-gradient-to-tr from-teal-500 to-emerald-400 rounded-xl shadow-lg shadow-teal-500/10">
              <BookOpen className="h-6 w-6 text-slate-950" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-teal-400 to-emerald-300">
                EduSpider Portal
              </span>
              <span className="ml-2 text-xs font-mono px-2 py-0.5 bg-slate-800 text-slate-400 rounded-full border border-slate-700">
                v2.0 Beta
              </span>
            </div>
          </div>

          <nav className="flex items-center space-x-1">
            <button
              onClick={() => { setActiveTab("scan"); setSelectedLibraryItem(null); }}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center space-x-2 ${
                activeTab === "scan" && !selectedLibraryItem
                  ? "bg-slate-800 text-teal-400 border border-slate-700/80 shadow-inner"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/50"
              }`}
            >
              <Globe className="h-4 w-4" />
              <span>Crawl & Scan Hub</span>
            </button>
            <button
              onClick={() => { setActiveTab("library"); setSelectedLibraryItem(null); }}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center space-x-2 relative ${
                activeTab === "library" || selectedLibraryItem
                  ? "bg-slate-800 text-teal-400 border border-slate-700/80 shadow-inner"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/50"
              }`}
            >
              <Database className="h-4 w-4" />
              <span>Research Library</span>
              {library.length > 0 && (
                <span className="absolute -top-1 -right-1 h-5 w-5 bg-teal-500 text-slate-950 text-xs font-bold rounded-full flex items-center justify-center border border-slate-950 animate-pulse">
                  {library.length}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 z-10">
        
        {/* Dynamic Animate State Switcher */}
        <AnimatePresence mode="wait">
          
          {/* Library Detail Viewer (Full Page Context Mode) */}
          {selectedLibraryItem ? (
            <motion.div
              key="detail-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* Back to library header */}
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setSelectedLibraryItem(null)}
                  className="flex items-center space-x-2 text-sm font-medium text-slate-400 hover:text-teal-400 transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Research Database</span>
                </button>
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-slate-500 font-mono">
                    Scanned: {selectedLibraryItem.timestamp}
                  </span>
                  <button
                    onClick={() => handleExportCSV(selectedLibraryItem)}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium border border-slate-700 transition-all duration-150"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Links CSV</span>
                  </button>
                </div>
              </div>

              {/* Header Title Block */}
              <div className="bg-gradient-to-r from-slate-900 to-slate-900/60 p-6 rounded-2xl border border-slate-800 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-5">
                  <Globe className="h-40 w-40" />
                </div>
                
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 bg-teal-500/10 text-teal-400 border border-teal-500/20 rounded-full text-xs font-medium tracking-wide">
                        {selectedLibraryItem.aiAnalysis?.category || "Educational Portal"}
                      </span>
                      <span className="text-xs font-mono text-slate-400 flex items-center bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700">
                        <Globe className="h-3 w-3 mr-1" />
                        {selectedLibraryItem.domain}
                      </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-100 tracking-tight">
                      {selectedLibraryItem.title}
                    </h1>
                    <p className="text-slate-400 text-sm leading-relaxed max-w-4xl">
                      {selectedLibraryItem.description || "No public description metadata detected on the root server index."}
                    </p>
                    <a 
                      href={selectedLibraryItem.url} 
                      target="_blank" 
                      referrerPolicy="no-referrer"
                      className="inline-flex items-center space-x-1 text-xs text-teal-400 hover:underline pt-2 font-mono"
                    >
                      <span>Visit Live Platform</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Bento Grid Analytics */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* AI Research Insight Card */}
                <div className="lg:col-span-2 space-y-6">
                  {selectedLibraryItem.aiAnalysis ? (
                    <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-6 relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-4 opacity-10">
                        <Sparkles className="h-24 w-24 text-teal-400" />
                      </div>

                      <div className="flex items-center space-x-2">
                        <Sparkles className="h-5 w-5 text-teal-400" />
                        <h2 className="text-lg font-bold text-slate-200">Gemini Academic Research Analysis</h2>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        {/* Summary & Value */}
                        <div className="space-y-4">
                          <div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono mb-1">
                              Resource Summary
                            </h3>
                            <p className="text-sm text-slate-300 leading-relaxed">
                              {selectedLibraryItem.aiAnalysis.summary}
                            </p>
                          </div>
                          <div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono mb-1">
                              Academic Value Assessment
                            </h3>
                            <p className="text-sm text-slate-300 leading-relaxed italic bg-slate-950 p-3 rounded-lg border border-slate-800/80">
                              "{selectedLibraryItem.aiAnalysis.academicValue}"
                            </p>
                          </div>
                        </div>

                        {/* Topics & Learning paths */}
                        <div className="space-y-4">
                          <div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono mb-1.5">
                              Core Index Topics
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedLibraryItem.aiAnalysis.keyTopics.map((topic, idx) => (
                                <span key={idx} className="text-xs bg-slate-850 text-slate-300 px-2.5 py-1 rounded-md border border-slate-800">
                                  #{topic}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono mb-1.5">
                              Suggested Deep-Dive Queries
                            </h3>
                            <ul className="space-y-1.5 text-xs text-slate-400">
                              {selectedLibraryItem.aiAnalysis.suggestedQueries.map((query, idx) => (
                                <li key={idx} className="flex items-start">
                                  <ChevronRight className="h-3.5 w-3.5 text-teal-400 shrink-0 mt-0.5 mr-1" />
                                  <span>{query}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono mb-1.5">
                              Next Recommended Action Steps
                            </h3>
                            <ul className="space-y-1.5 text-xs text-slate-400">
                              {selectedLibraryItem.aiAnalysis.recommendedNextSteps.map((step, idx) => (
                                <li key={idx} className="flex items-start">
                                  <span className="w-4 h-4 rounded-full bg-teal-500/10 text-teal-400 flex items-center justify-center text-[10px] font-bold mr-1.5 mt-0.5 shrink-0 border border-teal-500/20">
                                    {idx + 1}
                                  </span>
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-900 rounded-2xl border border-slate-850 p-6 text-center text-slate-400 space-y-2">
                      <Sparkles className="h-8 w-8 text-slate-600 mx-auto" />
                      <p className="text-sm">No AI analysis available for this archived resource.</p>
                    </div>
                  )}

                  {/* Crawled Document Structure (Headings) */}
                  <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
                    <div className="flex items-center space-x-2">
                      <FileText className="h-5 w-5 text-teal-400" />
                      <h2 className="text-lg font-bold text-slate-200">Scraped Document Hierarchy</h2>
                    </div>

                    {selectedLibraryItem.headings && selectedLibraryItem.headings.length > 0 ? (
                      <div className="max-h-56 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                        {selectedLibraryItem.headings.map((h, idx) => (
                          <div key={idx} className="flex items-start space-x-3 text-sm py-1.5 border-b border-slate-850">
                            <span className="text-[10px] font-mono text-teal-400 bg-teal-900/20 px-1.5 py-0.5 rounded border border-teal-500/20 shrink-0">
                              {h.type.toUpperCase()}
                            </span>
                            <span className="text-slate-300 font-medium">{h.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-4 text-center text-slate-500 text-sm">
                        No heading hierarchies detected on this page.
                      </div>
                    )}
                  </div>
                </div>

                {/* Administrative Exposure & Security Audit */}
                <div className="space-y-6">
                  <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Shield className="h-5 w-5 text-teal-400" />
                        <h2 className="text-lg font-bold text-slate-200">Admin Path Scan</h2>
                      </div>
                      <span className="text-[10px] font-mono bg-slate-950 text-slate-400 px-2 py-0.5 rounded border border-slate-800">
                        Educational Audit
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      Checks if common login portals or management directories are exposed. Protected paths should return 401/403.
                    </p>

                    <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                      {selectedLibraryItem.adminPaths && selectedLibraryItem.adminPaths.length > 0 ? (
                        selectedLibraryItem.adminPaths.map((p, idx) => {
                          const isExposed = p.level === "exposed";
                          const isProtected = p.level === "protected";
                          const isRedirect = p.level === "redirect";
                          
                          return (
                            <div 
                              key={idx} 
                              className={`p-3 rounded-xl border flex flex-col space-y-1.5 transition-all ${
                                isExposed 
                                  ? "bg-rose-950/25 border-rose-500/30 text-rose-300" 
                                  : isProtected 
                                    ? "bg-emerald-950/15 border-emerald-500/20 text-emerald-300"
                                    : isRedirect
                                      ? "bg-amber-950/15 border-amber-500/20 text-amber-300"
                                      : "bg-slate-950 border-slate-850 text-slate-400"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-semibold tracking-wider">
                                  {p.path}
                                </span>
                                {isExposed ? (
                                  <span className="flex items-center text-[10px] bg-rose-500/10 text-rose-400 px-1.5 py-0.5 rounded font-mono border border-rose-500/20">
                                    <ShieldAlert className="h-3 w-3 mr-1 shrink-0" />
                                    Exposed
                                  </span>
                                ) : isProtected ? (
                                  <span className="flex items-center text-[10px] bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded font-mono border border-emerald-500/20">
                                    <ShieldCheck className="h-3 w-3 mr-1 shrink-0" />
                                    Secure
                                  </span>
                                ) : isRedirect ? (
                                  <span className="flex items-center text-[10px] bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded font-mono border border-amber-500/20">
                                    <RefreshCw className="h-3 w-3 mr-1 shrink-0" />
                                    Redirect
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-mono text-slate-500">
                                    Not Found
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                                <span className="truncate max-w-[180px]">{p.url}</span>
                                <span className="font-bold">{p.status > 0 ? p.status : "OFFLINE"}</span>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="text-center py-6 text-slate-500 text-sm">
                          No scan data found. Re-run scan to load administrative checkpoints.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Scraped Hyperlinks Table */}
              <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center space-x-2">
                    <Database className="h-5 w-5 text-teal-400" />
                    <div>
                      <h2 className="text-lg font-bold text-slate-200">Scraped & Indexed Hyperlinks</h2>
                      <p className="text-xs text-slate-400">
                        Discovered {selectedLibraryItem.links.length} primary reference links from this domain.
                      </p>
                    </div>
                  </div>

                  {/* Filter and search bar inside site details */}
                  <div className="flex flex-col sm:flex-row gap-2.5 items-center">
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                      <input
                        type="text"
                        placeholder="Search indexed links..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 pl-9 pr-4 py-2 rounded-xl text-xs focus:ring-1 focus:ring-teal-500/50 focus:border-teal-500/50 focus:outline-none transition-all placeholder:text-slate-500"
                      />
                    </div>

                    <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-xl w-full sm:w-auto">
                      <button
                        onClick={() => setLinkFilter("all")}
                        className={`px-3 py-1 text-[11px] font-medium rounded-lg transition-all ${
                          linkFilter === "all" ? "bg-slate-800 text-teal-400" : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        All
                      </button>
                      <button
                        onClick={() => setLinkFilter("internal")}
                        className={`px-3 py-1 text-[11px] font-medium rounded-lg transition-all ${
                          linkFilter === "internal" ? "bg-slate-800 text-teal-400" : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Internal
                      </button>
                      <button
                        onClick={() => setLinkFilter("external")}
                        className={`px-3 py-1 text-[11px] font-medium rounded-lg transition-all ${
                          linkFilter === "external" ? "bg-slate-800 text-teal-400" : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        External
                      </button>
                    </div>
                  </div>
                </div>

                {/* Links Table */}
                <div className="border border-slate-850 rounded-xl overflow-hidden bg-slate-950">
                  <div className="max-h-96 overflow-y-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-900 border-b border-slate-850 text-xs text-slate-400 font-mono">
                          <th className="py-3 px-4">Index</th>
                          <th className="py-3 px-4">Anchor Display Name / Title</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Target Absolute URL</th>
                          <th className="py-3 px-4 text-right">Navigate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/60 text-sm">
                        {filteredLinks.length > 0 ? (
                          filteredLinks.map((link, index) => (
                            <tr key={index} className="hover:bg-slate-900/40 transition-colors">
                              <td className="py-3 px-4 font-mono text-xs text-slate-500">
                                #{String(index + 1).padStart(3, "0")}
                              </td>
                              <td className="py-3 px-4 text-slate-200 font-medium max-w-[240px] truncate">
                                {link.text || <span className="text-slate-600 italic">No Anchor Text</span>}
                              </td>
                              <td className="py-3 px-4">
                                {link.isExternal ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-950 text-indigo-400 border border-indigo-500/10">
                                    External
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400 border border-slate-700/50">
                                    Internal
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-slate-400 max-w-[360px] truncate">
                                {link.url}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <a
                                  href={link.url}
                                  target="_blank"
                                  referrerPolicy="no-referrer"
                                  className="inline-flex items-center space-x-1 text-xs text-teal-400 hover:text-teal-300 font-mono transition-colors"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                              No links found matching your active filter keywords.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : activeTab === "scan" ? (
            
            // New Scan Hub Layout
            <motion.div
              key="scan-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-8"
            >
              {/* Educational Platform Description Hero Section */}
              <div className="text-center max-w-3xl mx-auto space-y-4 py-4">
                <div className="inline-flex items-center space-x-2 bg-teal-500/10 border border-teal-500/20 px-3.5 py-1.5 rounded-full text-xs font-semibold text-teal-400 tracking-wide uppercase">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-teal-400 mr-1" />
                  Educational URL Scraper & Security Audit Lab
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-100 tracking-tight leading-none">
                  Index Educational Resources & Scan <span className="bg-clip-text text-transparent bg-gradient-to-r from-teal-400 to-emerald-300">Administrative Paths</span>
                </h1>
                <p className="text-slate-400 text-sm leading-relaxed max-w-2xl mx-auto">
                  Provide any target root web address to extract underlying educational documents, map page layout structural headings, scan administrative exposure risks, and receive AI key-concept index cards.
                </p>
              </div>

              {/* Central Scan Input Box */}
              <div className="max-w-4xl mx-auto">
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-tr from-teal-500/5 via-transparent to-transparent pointer-events-none" />

                  {/* Input Form */}
                  <div className="space-y-4">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">
                      Target Web Domain or Resource URL
                    </label>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <div className="relative flex-1">
                        <Globe className="absolute left-4 top-3.5 h-5 w-5 text-slate-500" />
                        <input
                          type="text"
                          placeholder="e.g., https://en.wikipedia.org/wiki/Open_educational_resources"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleScrapeAndScan(urlInput);
                          }}
                          className="w-full bg-slate-950 border border-slate-800 text-slate-100 pl-12 pr-4 py-3.5 rounded-2xl text-sm focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/40 focus:outline-none transition-all placeholder:text-slate-600 font-mono"
                          disabled={isLoading}
                        />
                      </div>
                      <button
                        onClick={() => handleScrapeAndScan(urlInput)}
                        disabled={isLoading || !urlInput.trim()}
                        className="px-6 py-3.5 bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 rounded-2xl font-semibold text-sm transition-all shadow-lg shadow-teal-500/10 hover:shadow-teal-400/20 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center space-x-2 shrink-0"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Processing...</span>
                          </>
                        ) : (
                          <>
                            <span>Scrape & Scan URL</span>
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>

                    {/* Presets Grid */}
                    <div className="pt-2">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-widest font-mono mr-2">
                        Quick Start Reference Portals:
                      </span>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {PRESET_SITES.map((site) => (
                          <button
                            key={site.name}
                            onClick={() => {
                              setUrlInput(site.url);
                              handleScrapeAndScan(site.url);
                            }}
                            disabled={isLoading}
                            className="text-xs bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-teal-400 px-3.5 py-2 rounded-xl border border-slate-800 hover:border-teal-500/30 transition-all font-medium"
                          >
                            {site.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Progress Stepper Loading UI */}
              <AnimatePresence>
                {isLoading && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="max-w-2xl mx-auto overflow-hidden bg-slate-900/60 border border-slate-850 rounded-2xl p-6 shadow-lg"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-teal-400 font-semibold flex items-center">
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          Indexing Pipeline Active
                        </span>
                        <span className="text-slate-500">Step {Math.min(loadingStep + 1, 4)} of 4</span>
                      </div>

                      {/* Loading Progress Bar */}
                      <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-teal-500 to-emerald-400 h-full transition-all duration-700 ease-out"
                          style={{ width: `${(Math.min(loadingStep + 1, 4) / 4) * 100}%` }}
                        />
                      </div>

                      {/* Stepper text items */}
                      <div className="grid grid-cols-1 gap-2 pt-2">
                        <div className={`flex items-center space-x-2.5 text-xs font-mono transition-all duration-200 ${loadingStep >= 0 ? 'text-teal-400 font-medium' : 'text-slate-600'}`}>
                          <CheckCircle2 className={`h-4 w-4 shrink-0 ${loadingStep > 0 ? 'text-teal-400 fill-teal-400/10' : loadingStep === 0 ? 'text-teal-400 animate-pulse' : 'text-slate-700'}`} />
                          <span>Connecting & scraping root source tree...</span>
                        </div>
                        <div className={`flex items-center space-x-2.5 text-xs font-mono transition-all duration-200 ${loadingStep >= 1 ? 'text-teal-400 font-medium' : 'text-slate-600'}`}>
                          <CheckCircle2 className={`h-4 w-4 shrink-0 ${loadingStep > 1 ? 'text-teal-400 fill-teal-400/10' : loadingStep === 1 ? 'text-teal-400 animate-pulse' : 'text-slate-700'}`} />
                          <span>Mapping page headings & extracting target hyperlinks...</span>
                        </div>
                        <div className={`flex items-center space-x-2.5 text-xs font-mono transition-all duration-200 ${loadingStep >= 2 ? 'text-teal-400 font-medium' : 'text-slate-600'}`}>
                          <CheckCircle2 className={`h-4 w-4 shrink-0 ${loadingStep > 2 ? 'text-teal-400 fill-teal-400/10' : loadingStep === 2 ? 'text-teal-400 animate-pulse' : 'text-slate-700'}`} />
                          <span>Testing potential administrative exposure paths (401/403 controls)...</span>
                        </div>
                        <div className={`flex items-center space-x-2.5 text-xs font-mono transition-all duration-200 ${loadingStep >= 3 ? 'text-teal-400 font-medium' : 'text-slate-600'}`}>
                          <CheckCircle2 className={`h-4 w-4 shrink-0 ${loadingStep > 3 ? 'text-teal-400 fill-teal-400/10' : loadingStep === 3 ? 'text-teal-400 animate-pulse' : 'text-slate-700'}`} />
                          <span>Gemini AI organizing scholarly categories & study recommendations...</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Error Display Card */}
              {loadingError && (
                <div className="max-w-2xl mx-auto bg-rose-950/20 border border-rose-500/20 rounded-2xl p-5 flex items-start space-x-3 text-rose-300">
                  <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="font-bold text-sm text-rose-200">Scraping Interrupted</h4>
                    <p className="text-xs text-rose-300/90 leading-relaxed">{loadingError}</p>
                    <p className="text-[10px] font-mono text-rose-400/60 pt-1">
                      Check that the target server is online and permits crawler user-agents.
                    </p>
                  </div>
                </div>
              )}

              {/* Successful scan summary panel */}
              {scrapedData && !isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-6"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-200 flex items-center">
                      <CheckCircle2 className="h-5 w-5 text-teal-400 mr-2" />
                      Website Scan & Scrape Report
                    </h2>
                    <button
                      onClick={() => {
                        // Find this item in library and select it
                        const found = library.find(item => item.domain === scrapedData.domain);
                        if (found) {
                          setSelectedLibraryItem(found);
                        }
                      }}
                      className="px-4 py-2 bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 border border-teal-500/20 rounded-xl text-xs font-semibold tracking-wide transition-all"
                    >
                      Explore Interactive Portal
                    </button>
                  </div>

                  {/* Summary Box */}
                  <div className="bg-slate-900 rounded-2xl p-6 border border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-6">
                    <div className="md:col-span-2 space-y-2">
                      <span className="text-[10px] font-mono bg-slate-800 text-slate-400 px-2.5 py-0.5 rounded border border-slate-700">
                        {scrapedData.domain}
                      </span>
                      <h3 className="font-extrabold text-lg text-slate-100">{scrapedData.title}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {scrapedData.description || "No public metadata description found on server index."}
                      </p>
                    </div>

                    <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500 font-mono uppercase font-bold">Admin Audit</span>
                        <Shield className="h-4 w-4 text-emerald-400" />
                      </div>
                      <div className="mt-2">
                        <div className="text-2xl font-bold font-mono text-slate-200">
                          {totalExposedCount + totalProtectedCount} checked
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center space-x-1.5 mt-1">
                          <span className="text-rose-400 font-bold">{totalExposedCount} Exposed</span>
                          <span>•</span>
                          <span className="text-emerald-400">{totalProtectedCount} Secure</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500 font-mono uppercase font-bold">Indexed Links</span>
                        <Database className="h-4 w-4 text-teal-400" />
                      </div>
                      <div className="mt-2">
                        <div className="text-2xl font-bold font-mono text-teal-400">
                          {scrapedData.links.length} links
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Successfully categorized & cataloged.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Two-column layout: Admin scan info + Link type distribution pie chart */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left: Educational info box */}
                    <div className="lg:col-span-2 bg-teal-500/5 border border-teal-500/10 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                      <div className="flex items-start space-x-3.5">
                        <Info className="h-5 w-5 text-teal-400 shrink-0 mt-0.5" />
                        <div className="space-y-1.5">
                          <h4 className="font-bold text-sm text-teal-300">Administrative Portal Scanning Purpose</h4>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            This auditing module probes common directory endpoints (like <code className="bg-slate-950 px-1 py-0.5 rounded text-slate-300 font-mono">/admin</code>, <code className="bg-slate-950 px-1 py-0.5 rounded text-slate-300 font-mono">/wp-admin</code>, <code className="bg-slate-950 px-1 py-0.5 rounded text-slate-300 font-mono">/dashboard</code> with various extensions) on the host's server. An exposed administration portal returning a <span className="text-teal-400 font-mono font-bold">200 OK</span> without properly configured authentication guards or firewalls poses exposure risks.
                          </p>
                        </div>
                      </div>
                      
                      <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                        <span>Checkpoints tested: {totalExposedCount + totalProtectedCount} paths</span>
                        <span>Extensions tested: A to Z (.php, .html, .asp, .aspx, .jsp, directories)</span>
                      </div>
                    </div>

                    {/* Right: Pie Chart visualizer */}
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-3">
                      <div>
                        <h4 className="font-bold text-sm text-slate-200">Link Distribution Analysis</h4>
                        <p className="text-[11px] text-slate-400">Ratio of internal structure vs. external reference connections</p>
                      </div>

                      {scrapedData.links.length > 0 ? (
                        <div className="h-44 w-full relative flex items-center justify-center">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={[
                                  { name: "Internal", value: scrapedData.links.filter(l => !l.isExternal).length },
                                  { name: "External", value: scrapedData.links.filter(l => l.isExternal).length }
                                ]}
                                cx="50%"
                                cy="50%"
                                innerRadius={42}
                                outerRadius={60}
                                paddingAngle={4}
                                dataKey="value"
                              >
                                <Cell fill="#14b8a6" /> {/* teal-500 */}
                                <Cell fill="#6366f1" /> {/* indigo-500 */}
                              </Pie>
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: "#0b0f19",
                                  border: "1px solid #1e293b",
                                  borderRadius: "8px",
                                  fontSize: "11px",
                                  fontFamily: "monospace",
                                  color: "#cbd5e1"
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          
                          {/* Inner Label */}
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-xl font-black font-mono text-slate-200">
                              {scrapedData.links.length}
                            </span>
                            <span className="text-[9px] text-slate-500 uppercase tracking-widest font-mono">
                              Total
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="h-44 flex items-center justify-center text-xs text-slate-500 font-mono">
                          No links extracted to visualize.
                        </div>
                      )}

                      {/* Legend */}
                      <div className="flex items-center justify-around pt-1.5 text-[11px] font-mono border-t border-slate-800/60">
                        <div className="flex items-center space-x-1.5">
                          <span className="h-2 w-2 rounded-full bg-teal-500" />
                          <span className="text-slate-300">Internal: {scrapedData.links.filter(l => !l.isExternal).length}</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <span className="h-2 w-2 rounded-full bg-indigo-500" />
                          <span className="text-slate-300">External: {scrapedData.links.filter(l => l.isExternal).length}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Exposed Admin Portals Detected */}
                  {adminPaths.length > 0 && (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <ShieldAlert className="h-5 w-5 text-rose-400" />
                          <h3 className="font-bold text-slate-200">Active Administrative Checkpoint Status</h3>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">Found {adminPaths.filter(p => p.level !== 'missing').length} active endpoints</span>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {adminPaths.filter(p => p.level !== 'missing').map((p, idx) => {
                          const isExposed = p.level === "exposed";
                          const isProtected = p.level === "protected";
                          const isRedirect = p.level === "redirect";
                          
                          return (
                            <div 
                              key={idx} 
                              className={`p-3.5 rounded-xl border flex flex-col justify-between space-y-2 transition-all ${
                                isExposed 
                                  ? "bg-rose-950/25 border-rose-500/30 text-rose-300" 
                                  : isProtected 
                                    ? "bg-emerald-950/15 border-emerald-500/20 text-emerald-300"
                                    : "bg-amber-950/15 border-amber-500/20 text-amber-300"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-mono font-bold">{p.path}</span>
                                <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase flex items-center ${
                                  isExposed 
                                    ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                                    : isProtected 
                                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                                      : "bg-amber-500/10 border-amber-500/20 text-amber-400"
                                }`}>
                                  {isExposed ? "Exposed (200)" : isProtected ? "Protected (403)" : `Redirect (${p.status})`}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                                <a 
                                  href={p.url} 
                                  target="_blank" 
                                  rel="noreferrer" 
                                  className="truncate max-w-[180px] hover:underline flex items-center space-x-1"
                                >
                                  <span>{p.url}</span>
                                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              </div>
                            </div>
                          );
                        })}
                        {adminPaths.filter(p => p.level !== 'missing').length === 0 && (
                          <div className="col-span-full py-6 text-center text-xs text-slate-500 font-mono bg-slate-950 rounded-xl border border-slate-850">
                            No active administrative endpoints or portals were detected during scan.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </motion.div>
          ) : (
            
            // Library View Layout
            <motion.div
              key="library-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Library Toolbar controls */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-850 pb-6">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-100 tracking-tight">
                    Indexed Scholarly Archives
                  </h1>
                  <p className="text-xs text-slate-400">
                    Search and explore all websites mapped and categorized by EduSpider.
                  </p>
                </div>

                <div className="flex flex-col lg:flex-row gap-3 items-center">
                  {/* Backup / Export / Import Utility Group */}
                  <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 p-1.5 rounded-xl w-full sm:w-auto">
                    <span className="text-[10px] font-mono font-bold text-slate-500 uppercase px-1.5 shrink-0">Backup:</span>
                    <button
                      onClick={handleExportLibraryJSON}
                      title="Export entire library database to JSON backup file"
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-950 hover:bg-slate-800 text-teal-400 rounded-lg border border-slate-800 hover:border-teal-500/20 transition-all flex items-center space-x-1 shrink-0 cursor-pointer"
                    >
                      <Download className="h-3 w-3 text-teal-400" />
                      <span>JSON Backup</span>
                    </button>
                    <button
                      onClick={handleExportLibraryCSV}
                      title="Export library summary index to CSV file"
                      className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-950 hover:bg-slate-800 text-teal-400 rounded-lg border border-slate-800 hover:border-teal-500/20 transition-all flex items-center space-x-1 shrink-0 cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3 w-3 text-emerald-400" />
                      <span>CSV Index</span>
                    </button>
                    <label className="cursor-pointer px-2.5 py-1.5 text-[11px] font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 rounded-lg transition-all flex items-center space-x-1 shrink-0">
                      <Upload className="h-3 w-3" />
                      <span>Import</span>
                      <input
                        type="file"
                        accept=".json"
                        onChange={handleImportLibraryJSON}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 items-center w-full sm:w-auto">
                    {/* Category Filter */}
                  <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 p-1.5 rounded-xl w-full sm:w-auto">
                    <Filter className="h-3.5 w-3.5 text-slate-500 ml-1.5" />
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="bg-transparent text-xs text-slate-300 border-none outline-none focus:ring-0 pr-6 font-medium cursor-pointer"
                    >
                      {libraryCategories.map(cat => (
                        <option key={cat} value={cat} className="bg-slate-950 text-slate-300">
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Search bar */}
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search scanned portals..."
                      value={librarySearchQuery}
                      onChange={(e) => setLibrarySearchQuery(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 text-slate-200 pl-9 pr-4 py-2 rounded-xl text-xs focus:ring-1 focus:ring-teal-500/50 focus:border-teal-500/50 focus:outline-none transition-all placeholder:text-slate-500"
                    />
                  </div>
                </div>
              </div>
            </div>

              {/* Saved Portals Grid */}
              {filteredLibrary.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredLibrary.map((item) => {
                    const exposedCount = item.adminPaths.filter(p => p.level === "exposed").length;
                    
                    return (
                      <motion.div
                        key={item.id}
                        layoutId={`card-${item.id}`}
                        onClick={() => setSelectedLibraryItem(item)}
                        className="bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-teal-500/25 rounded-2xl p-5 space-y-4 cursor-pointer transition-all duration-200 shadow-lg group relative flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono bg-teal-500/10 text-teal-400 border border-teal-500/20 px-2 py-0.5 rounded">
                              {item.aiAnalysis?.category || "General Research"}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {item.timestamp.split(",")[0]}
                            </span>
                          </div>

                          <h3 className="font-bold text-slate-200 group-hover:text-teal-400 transition-colors line-clamp-1">
                            {item.title}
                          </h3>
                          <span className="block text-[10px] font-mono text-slate-400 truncate">
                            {item.domain}
                          </span>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {item.description || "No description tags available for this web resource."}
                          </p>
                        </div>

                        {/* Metadata stats */}
                        <div className="pt-4 border-t border-slate-850 flex items-center justify-between mt-auto">
                          <div className="flex items-center space-x-3 text-xs font-mono text-slate-400">
                            <span className="flex items-center">
                              <Database className="h-3.5 w-3.5 text-teal-400 mr-1" />
                              {item.links.length} Links
                            </span>
                            <span className="flex items-center">
                              <Shield className={`h-3.5 w-3.5 mr-1 ${exposedCount > 0 ? "text-rose-400" : "text-emerald-400"}`} />
                              {exposedCount} exposed
                            </span>
                          </div>

                          <button
                            onClick={(e) => handleDeleteLibraryItem(item.id, e)}
                            className="p-1.5 hover:bg-rose-500/10 text-slate-600 hover:text-rose-400 rounded-lg transition-colors"
                            title="Delete index card"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16 bg-slate-900/30 border border-slate-850 rounded-2xl space-y-3">
                  <Database className="h-10 w-10 text-slate-600 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-300">No Scholarly Portals Indexed Yet</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Scan a new educational web page or domain to automatically generate deep-dive research cards here.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab("scan")}
                    className="mt-2 text-xs bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold px-4 py-2 rounded-xl transition-colors"
                  >
                    Index First Website
                  </button>
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>

      </main>

      {/* Cyber Security Ethical Warning Footer */}
      <footer className="mt-auto border-t border-slate-900 bg-slate-950/60 py-6 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-2">
          <div className="inline-flex items-center space-x-1.5 text-[10px] text-amber-500 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 font-mono tracking-wider uppercase font-bold">
            <ShieldWarning className="h-3.5 w-3.5" />
            <span>Ethical Web Research Scope & Sandbox Warning</span>
          </div>
          <p className="text-xs text-slate-500 max-w-4xl mx-auto leading-relaxed">
            EduSpider Portal is designed strictly for academic, research, and web security educational purposes. All automated scanner actions and directory discoveries are conducted via standard HTTP metadata probes. Users must ensure compliance with targeted platforms' robot policies and terms of usage.
          </p>
          <p className="text-[10px] text-slate-600 font-mono">
            &copy; {new Date().getFullYear()} EduSpider Laboratory. Licensed for Academic Indexing.
          </p>
        </div>
      </footer>
    </div>
  );
}
