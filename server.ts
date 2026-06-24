import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as cheerio from "cheerio";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK lazily
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("GEMINI_API_KEY is not defined in environment variables. AI features may fail.");
    }
    aiClient = new GoogleGenAI({ apiKey: apiKey || "" });
  }
  return aiClient;
}

// Admin / Path finder checklist - Comprehensive set of common administrative directories and extensions
const COMMON_ADMIN_PATHS = [
  "/admin",
  "/admin/",
  "/admin.php",
  "/admin.html",
  "/admin.asp",
  "/admin.aspx",
  "/admin.jsp",
  "/admin/login",
  "/admin/login.php",
  "/admin/login.html",
  "/admin/dashboard",
  "/admin/dashboard.php",
  "/admin/dashboard.html",
  "/wp-admin",
  "/wp-admin/",
  "/wp-login.php",
  "/administrator",
  "/administrator/",
  "/administrator.php",
  "/administrator.html",
  "/administrator.asp",
  "/administrator.aspx",
  "/administrator.jsp",
  "/dashboard",
  "/dashboard/",
  "/dashboard.php",
  "/dashboard.html",
  "/portal",
  "/portal/",
  "/portal.php",
  "/portal.html",
  "/cpanel",
  "/cpanel/",
  "/cpanel.php",
  "/login",
  "/login.php",
  "/login.html",
  "/login.asp",
  "/login.aspx",
  "/login.jsp",
  "/user/login",
  "/user/login.php",
  "/user/login.html",
  "/manage",
  "/manage.php",
  "/manage.html",
  "/controlpanel",
  "/controlpanel.html",
  "/controlpanel.php",
  "/backend",
  "/backend.php",
  "/backend.html",
  "/secure",
  "/secure.php",
  "/console",
  "/console.php",
  "/console.html",
  "/api/docs",
  "/swagger"
];

// 1. Scrape Endpoint: Fetches page content and extracts all links + headings
app.post("/api/scrape", async (req: express.Request, res: express.Response) => {
  try {
    const { url } = req.body;
    if (!url) {
       res.status(400).json({ error: "URL is required" });
       return;
    }

    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = "http://" + targetUrl;
    }

    const parsedUrl = new URL(targetUrl);
    const baseUrl = parsedUrl.origin;

    // Special local simulation for safe education testing
    if (targetUrl.includes("demo-lab.local")) {
      res.json({
        title: "Secure Academy & Lab - Penetration Testing Practice Site",
        description: "An educational demonstration application containing simulated admin entrypoints, user portals, and diagnostic targets.",
        headings: [
          { type: "h1", text: "Welcome to Secure Academy Labs" },
          { type: "h2", text: "Authorized Research and Penetration Testing Workstation" },
          { type: "h3", text: "Active Lab Directories" },
          { type: "h3", text: "Audit & Policy Guidelines" }
        ],
        links: [
          { text: "Lab Directory Index", url: "http://demo-lab.local/directory", isExternal: false },
          { text: "Educational Curriculum", url: "http://demo-lab.local/courses", isExternal: false },
          { text: "Home Portal", url: "http://demo-lab.local/", isExternal: false },
          { text: "Student Portal (Protected)", url: "http://demo-lab.local/portal", isExternal: false },
          { text: "External Security Standard OWASP", url: "https://owasp.org", isExternal: true },
          { text: "Mitre CWE Database", url: "https://cwe.mitre.org", isExternal: true },
          { text: "NIST Cyber Security Framework", url: "https://www.nist.gov/cyberframework", isExternal: true }
        ],
        url: targetUrl,
        domain: "demo-lab.local"
      });
      return;
    }

    // Fetch the HTML with a timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "EduSpider-Crawler/1.0 (Educational Link Indexer & Security Auditor)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8"
      }
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      res.status(response.status).json({ error: `Failed to fetch URL. Status: ${response.status} ${response.statusText}` });
      return;
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    // Extract basic page metadata
    const pageTitle = $("title").text().trim() || parsedUrl.hostname;
    const metaDescription = $('meta[name="description"]').attr("content")?.trim() || "";
    
    // Extract headings
    const headings: { type: string; text: string }[] = [];
    $("h1, h2, h3").each((_, elem) => {
      const text = $(elem).text().trim();
      if (text && text.length < 200) {
        headings.push({
          type: elem.name,
          text
        });
      }
    });

    // Extract links
    const links: { text: string; url: string; isExternal: boolean }[] = [];
    $("a").each((_, elem) => {
      const href = $(elem).attr("href")?.trim();
      const text = $(elem).text().trim() || $(elem).attr("title")?.trim() || "Link";
      
      if (href && !href.startsWith("#") && !href.startsWith("javascript:") && !href.startsWith("mailto:") && !href.startsWith("tel:")) {
        try {
          const absoluteUrl = new URL(href, targetUrl).toString();
          const isExternal = new URL(absoluteUrl).origin !== baseUrl;
          
          // Check for duplicate absolute URLs
          if (!links.some(l => l.url === absoluteUrl)) {
            links.push({
              text: text.substring(0, 100),
              url: absoluteUrl,
              isExternal
            });
          }
        } catch (e) {
          // Ignore invalid URLs
        }
      }
    });

    res.json({
      title: pageTitle,
      description: metaDescription,
      headings: headings.slice(0, 20),
      links: links.slice(0, 150),
      url: targetUrl,
      domain: parsedUrl.hostname
    });
  } catch (error: any) {
    console.error("Error scraping webpage:", error);
    res.status(500).json({ error: error.message || "An error occurred while scraping the page" });
  }
});

// 2. Scan Admin Endpoint: Checks common admin/login paths for a given domain
app.post("/api/scan-admin", async (req: express.Request, res: express.Response) => {
  try {
    const { url } = req.body;
    if (!url) {
       res.status(400).json({ error: "URL is required" });
       return;
    }

    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = "http://" + targetUrl;
    }

    const parsedUrl = new URL(targetUrl);
    const baseUrl = parsedUrl.origin;

    // Special local simulation for safe education testing
    if (targetUrl.includes("demo-lab.local")) {
      const results = COMMON_ADMIN_PATHS.map((pPath) => {
        const fullPathUrl = `http://demo-lab.local${pPath}`;
        let status = 404;
        let statusText = "Not Found (404)";
        let level: "exposed" | "protected" | "missing" | "redirect" = "missing";

        // Preload interesting paths with exposure statuses
        if (pPath === "/admin" || pPath === "/dashboard" || pPath === "/console") {
          status = 200;
          statusText = "Accessible (200 OK)";
          level = "exposed";
        } else if (pPath === "/wp-admin" || pPath === "/administrator" || pPath === "/secure" || pPath === "/controlpanel") {
          status = 403;
          statusText = "Protected (403 Forbidden/Unauthorized)";
          level = "protected";
        } else if (pPath === "/portal" || pPath === "/login" || pPath === "/manage") {
          status = 301;
          statusText = "Redirect (301)";
          level = "redirect";
        }

        return {
          path: pPath,
          url: fullPathUrl,
          status,
          statusText,
          level
        };
      });

      res.json({
        domain: "demo-lab.local",
        baseUrl: "http://demo-lab.local",
        scanTime: new Date().toISOString(),
        results
      });
      return;
    }

    // Scan paths concurrently with individual timeouts
    const scanPromises = COMMON_ADMIN_PATHS.map(async (pPath) => {
      const fullPathUrl = `${baseUrl}${pPath}`;
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500); // 3.5s timeout per path

        const response = await fetch(fullPathUrl, {
          method: "HEAD", // HEAD is faster and lighter
          signal: controller.signal,
          headers: {
            "User-Agent": "EduSpider-Security-Auditor/1.0"
          }
        });

        clearTimeout(timeoutId);

        // Map status codes to risk/status levels
        let statusText = "Active";
        let level: "exposed" | "protected" | "missing" | "redirect" = "missing";

        if (response.status === 200) {
          statusText = "Accessible (200 OK)";
          level = "exposed";
        } else if (response.status === 401 || response.status === 403) {
          statusText = `Protected (${response.status} Forbidden/Unauthorized)`;
          level = "protected";
        } else if (response.status >= 300 && response.status < 400) {
          statusText = `Redirect (${response.status})`;
          level = "redirect";
        } else if (response.status === 404) {
          statusText = "Not Found (404)";
          level = "missing";
        } else {
          statusText = `Response (${response.status})`;
          level = response.status < 500 ? "protected" : "missing";
        }

        return {
          path: pPath,
          url: fullPathUrl,
          status: response.status,
          statusText,
          level
        };
      } catch (err: any) {
        // If HEAD failed or is blocked, try GET as fallback or report offline
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3500);
          const response = await fetch(fullPathUrl, {
            method: "GET",
            signal: controller.signal,
            headers: { "User-Agent": "EduSpider-Security-Auditor/1.0" }
          });
          clearTimeout(timeoutId);

          let level: "exposed" | "protected" | "missing" | "redirect" = "missing";
          if (response.status === 200) level = "exposed";
          else if (response.status === 401 || response.status === 403) level = "protected";
          else if (response.status >= 300 && response.status < 400) level = "redirect";

          return {
            path: pPath,
            url: fullPathUrl,
            status: response.status,
            statusText: response.status === 200 ? "Accessible (200 OK)" : `Response (${response.status})`,
            level
          };
        } catch (getErr) {
          return {
            path: pPath,
            url: fullPathUrl,
            status: 0,
            statusText: "Connection Timeout / Offline",
            level: "missing" as const
          };
        }
      }
    });

    const results = await Promise.all(scanPromises);

    res.json({
      domain: parsedUrl.hostname,
      baseUrl,
      scanTime: new Date().toISOString(),
      results
    });
  } catch (error: any) {
    console.error("Error scanning admin URLs:", error);
    res.status(500).json({ error: error.message || "An error occurred while scanning paths" });
  }
});

// 3. AI Analyze Endpoint: Leverages Gemini to summarize, categorize, and extract research value
app.post("/api/analyze", async (req: express.Request, res: express.Response) => {
  try {
    const { title, description, headings, links, url } = req.body;
    
    if (!title && !description) {
      res.status(400).json({ error: "Context (title/description) is required for AI analysis" });
      return;
    }

    const ai = getAiClient();
    const headingsText = headings ? headings.map((h: any) => `- [${h.type}] ${h.text}`).join("\n") : "None";
    const linksSummary = links ? links.slice(0, 40).map((l: any) => `- ${l.text} (${l.url})`).join("\n") : "None";

    const prompt = `
      You are an expert AI Research Assistant and Web Security Auditor. 
      Analyze the following scraped metadata from a website and generate a highly-structured JSON research card.

      WEBPAGE DETAILS:
      - Title: "${title}"
      - Original URL: "${url}"
      - Description: "${description || "None provided"}"
      - Major headings:
      ${headingsText}
      - Discovered links (sample):
      ${linksSummary}

      Your task is to respond with a JSON object containing the following keys (strict JSON schema):
      {
        "category": "One main category matching educational subjects, e.g., 'Computer Science & Coding', 'Mathematics', 'Science & Technology', 'Web Security & PenTesting', 'Humanities & Literature', 'General Education'",
        "summary": "A concise 3-4 sentence professional summary of the website's educational or reference purpose.",
        "keyTopics": ["3 to 5 key topics or concepts discussed on this page"],
        "academicValue": "A professional assessment (1-2 sentences) of this resource's suitability for student research, academic reference, or self-study.",
        "suggestedQueries": ["3 suggested search terms or queries for deep dive research on this topic"],
        "recommendedNextSteps": ["2 actionable learning tasks for someone studying this resource"]
      }

      Do not include any markdown backticks, leading comments, or extra text. Output ONLY valid, parsable JSON.
    `;

    let responseText = "";
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });
      responseText = response.text || "";
    } catch (apiError: any) {
      console.log("[Notice] Gemini API unavailable (possibly quota limit or 503). Using robust local fallback analysis.");
      // Construct a deterministic fallback response text
      const fallbackObj = {
        category: "General Education",
        summary: `Scraped analysis of "${title}". The indexed web resource contains structures of headings and primary hyperlinks suitable for learning and reference discovery.`,
        keyTopics: [title || "Web Resource", "Indexed Source", "Study Portal"],
        academicValue: "Useful as a starting reference page for discovering domain-specific links and general educational content.",
        suggestedQueries: [`${title || "Web resources"} reference`, `${title || "Web resources"} online guides`],
        recommendedNextSteps: ["Explore the primary mapped links on this portal", "Review top heading hierarchies to structure your study outline"]
      };
      responseText = JSON.stringify(fallbackObj);
    }

    // Clean up response if the model returned markdown code blocks
    let cleanText = responseText.trim();
    if (cleanText.startsWith("```json")) {
      cleanText = cleanText.substring(7);
    }
    if (cleanText.startsWith("```")) {
      cleanText = cleanText.substring(3);
    }
    if (cleanText.endsWith("```")) {
      cleanText = cleanText.substring(0, cleanText.length - 3);
    }
    cleanText = cleanText.trim();

    try {
      const parsedAnalysis = JSON.parse(cleanText);
      res.json(parsedAnalysis);
    } catch (parseError) {
      console.warn("Failed to parse Gemini JSON output. Raw output was:", responseText);
      // Fallback response structure
      res.json({
        category: "General Education",
        summary: `Scraped analysis of ${title}. The resource provides reference material and directory links related to academic topics.`,
        keyTopics: [title, "Web Resource", "Educational Links"],
        academicValue: "Suitable as a starting reference page for discovering general domain-related links.",
        suggestedQueries: [`${title} academic reference`, `${title} learning guide`],
        recommendedNextSteps: ["Explore the primary links on this portal", "Examine headings for subtopic breakdowns"]
      });
    }
  } catch (error: any) {
    console.error("Gemini analysis error:", error);
    res.status(500).json({ error: error.message || "An error occurred during Gemini AI analysis" });
  }
});

// Setup Vite middleware or static serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EduSpider Server running on http://localhost:${PORT}`);
  });
}

startServer();
