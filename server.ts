import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables.
dotenv.config();

const app = express();
const PORT = 3000;

// Increase payload size limit to accept base64 image data
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ limit: "25mb", extended: true }));

// Initialize Google Gen AI client with User-Agent set for telemetry
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Primary Endpoint: Plant Identification (Multimodal)
app.post("/api/identify", async (req: express.Request, res: express.Response): Promise<any> => {
  try {
    const { image, userMessage, locationContext } = req.body;

    if (!image) {
      return res.status(400).json({ error: "No image provided for plant identification." });
    }

    // Prepare content for standard identification or customized question with visual analysis.
    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
    const mimeTypeMatch = image.match(/^data:(image\/\w+);base64,/);
    const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/jpeg";

    const imagePart = {
      inlineData: {
        mimeType,
        data: base64Data,
      },
    };

    const textPart = {
      text: userMessage
        ? `Analyze this plant image. The user has also asked: "${userMessage}". Identify this plant and provide comprehensive diagnostic & care instructions reflecting their question. Response must follow the requested JSON structure.`
        : `Formally identify this plant from the image. Provide highly reliable, biological, and practical gardening information. Location context is: ${locationContext || "unspecified"}.`,
    };

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        plantName: {
          type: Type.STRING,
          description: "Visual or popular common name of the plant (e.g. Fiddle Leaf Fig, Rosemary)",
        },
        scientificName: {
          type: Type.STRING,
          description: "Binomial scientific classification name (e.g. Ficus lyrata, Salvia rosmarinus)",
        },
        confidence: {
          type: Type.NUMBER,
          description: "Confidence percentage score of the identification, from 0 to 100.",
        },
        description: {
          type: Type.STRING,
          description: "Rich 2-3 sentence overview describing the plant's appearance, origin, and characteristics as pictured.",
        },
        careInstructions: {
          type: Type.OBJECT,
          properties: {
            watering: {
              type: Type.STRING,
              description: "Watering guidelines including frequency, season changes, and moisture benchmarks.",
            },
            sunlight: {
              type: Type.STRING,
              description: "Optimal sunlight environment (e.g. Bright indirect light, full sun) and hourly durations.",
            },
            soil: {
              type: Type.STRING,
              description: "Best soil mediums, mixture recipes, and draining requirements.",
            },
            temperature: {
              type: Type.STRING,
              description: "Ideal temperature ranges in Celsius and Fahrenheit, including seasonal thresholds or frost advice.",
            },
            fertilizer: {
              type: Type.STRING,
              description: "Feeding frequency, recommended nutrient balance (NPK), and dormant season guidance.",
            },
          },
          required: ["watering", "sunlight", "soil", "temperature", "fertilizer"],
        },
        funFact: {
          type: Type.STRING,
          description: "An atypical, fascinating, or historical fact regarding the botanical specimen.",
        },
        toxicity: {
          type: Type.STRING,
          description: "Detailed safety status for household pets and children (toxic/non-toxic details).",
        },
        propagation: {
          type: Type.STRING,
          description: "Clear propagation methodologies (e.g. water cuttings, soil division, seed planting).",
        },
        commonIssues: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              symptom: { type: Type.STRING, description: "Typical issue (e.g. Yellow leaves, fungal spots)." },
              cause: { type: Type.STRING, description: "Botanical or cultural root cause of the symptom." },
              solution: { type: Type.STRING, description: "Remedial actions or solutions to fix the issue." },
            },
            required: ["symptom", "cause", "solution"],
          },
          description: "At least 3 typical issues or diseases this plant faces with visual identifiers and step-by-step cures.",
        },
      },
      required: [
        "plantName",
        "scientificName",
        "confidence",
        "description",
        "careInstructions",
        "funFact",
        "toxicity",
        "propagation",
        "commonIssues",
      ],
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: {
        parts: [imagePart, textPart],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: responseSchema,
        systemInstruction: "You are a Master Botanist and Gardening Assistant. Identify plants accurately with standard nomenclature and provide practical care insights.",
      },
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("No data returned from Gemini identification model.");
    }

    const result = JSON.parse(resultText.trim());
    res.json(result);
  } catch (error: any) {
    console.error("Plant identification error: ", error);
    res.status(500).json({ error: error.message || "Failed to identify plant image." });
  }
});

// Secondary Endpoint: Gardening Q&A Chat (Text-based or Image-Augmented)
app.post("/api/chat", async (req: express.Request, res: express.Response): Promise<any> => {
  try {
    const { message, history, currentPlant } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }

    // Build rich instructions using the current plant context to guide Gemini beautifully.
    let systemInstruction = "You are a warm, nurturing Master Gardener and Botanical Expert. Provide concise, constructive, and highly practical gardening advice.";
    if (currentPlant) {
      systemInstruction += ` The user is currently seeking advice regarding a plant identified as "${currentPlant.plantName}" (${currentPlant.scientificName}). Incorporate specific knowledge of its care needs: ${JSON.stringify(currentPlant.careInstructions)} when responding.`;
    }

    // Map history to contents for Gemini
    const contents: any[] = [];
    if (history && Array.isArray(history)) {
      history.forEach((chatItem: { role: "user" | "model"; text: string }) => {
        contents.push({
          role: chatItem.role === "user" ? "user" : "model",
          parts: [{ text: chatItem.text }],
        });
      });
    }

    // Append the latest user query
    contents.push({
      role: "user",
      parts: [{ text: message }],
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      },
    });

    if (!response.text) {
      throw new Error("Empty response from advisor.");
    }

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gardening chat error: ", error);
    res.status(500).json({ error: error.message || "Chat response failed." });
  }
});

// Configure Vite middleware in development or direct static assets fallback in production.
async function configureServer() {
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
    console.log(`Gardening Assistant server launched on http://0.0.0.0:${PORT}`);
  });
}

configureServer();
