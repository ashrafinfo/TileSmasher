var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
var import_genai = require("@google/genai");
var import_vite = require("vite");
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "25mb" }));
app.use(import_express.default.urlencoded({ limit: "25mb", extended: true }));
var ai = new import_genai.GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
app.post("/api/identify", async (req, res) => {
  try {
    const { image, userMessage, locationContext } = req.body;
    if (!image) {
      return res.status(400).json({ error: "No image provided for plant identification." });
    }
    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");
    const mimeTypeMatch = image.match(/^data:(image\/\w+);base64,/);
    const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/jpeg";
    const imagePart = {
      inlineData: {
        mimeType,
        data: base64Data
      }
    };
    const textPart = {
      text: userMessage ? `Analyze this plant image. The user has also asked: "${userMessage}". Identify this plant and provide comprehensive diagnostic & care instructions reflecting their question. Response must follow the requested JSON structure.` : `Formally identify this plant from the image. Provide highly reliable, biological, and practical gardening information. Location context is: ${locationContext || "unspecified"}.`
    };
    const responseSchema = {
      type: import_genai.Type.OBJECT,
      properties: {
        plantName: {
          type: import_genai.Type.STRING,
          description: "Visual or popular common name of the plant (e.g. Fiddle Leaf Fig, Rosemary)"
        },
        scientificName: {
          type: import_genai.Type.STRING,
          description: "Binomial scientific classification name (e.g. Ficus lyrata, Salvia rosmarinus)"
        },
        confidence: {
          type: import_genai.Type.NUMBER,
          description: "Confidence percentage score of the identification, from 0 to 100."
        },
        description: {
          type: import_genai.Type.STRING,
          description: "Rich 2-3 sentence overview describing the plant's appearance, origin, and characteristics as pictured."
        },
        careInstructions: {
          type: import_genai.Type.OBJECT,
          properties: {
            watering: {
              type: import_genai.Type.STRING,
              description: "Watering guidelines including frequency, season changes, and moisture benchmarks."
            },
            sunlight: {
              type: import_genai.Type.STRING,
              description: "Optimal sunlight environment (e.g. Bright indirect light, full sun) and hourly durations."
            },
            soil: {
              type: import_genai.Type.STRING,
              description: "Best soil mediums, mixture recipes, and draining requirements."
            },
            temperature: {
              type: import_genai.Type.STRING,
              description: "Ideal temperature ranges in Celsius and Fahrenheit, including seasonal thresholds or frost advice."
            },
            fertilizer: {
              type: import_genai.Type.STRING,
              description: "Feeding frequency, recommended nutrient balance (NPK), and dormant season guidance."
            }
          },
          required: ["watering", "sunlight", "soil", "temperature", "fertilizer"]
        },
        funFact: {
          type: import_genai.Type.STRING,
          description: "An atypical, fascinating, or historical fact regarding the botanical specimen."
        },
        toxicity: {
          type: import_genai.Type.STRING,
          description: "Detailed safety status for household pets and children (toxic/non-toxic details)."
        },
        propagation: {
          type: import_genai.Type.STRING,
          description: "Clear propagation methodologies (e.g. water cuttings, soil division, seed planting)."
        },
        commonIssues: {
          type: import_genai.Type.ARRAY,
          items: {
            type: import_genai.Type.OBJECT,
            properties: {
              symptom: { type: import_genai.Type.STRING, description: "Typical issue (e.g. Yellow leaves, fungal spots)." },
              cause: { type: import_genai.Type.STRING, description: "Botanical or cultural root cause of the symptom." },
              solution: { type: import_genai.Type.STRING, description: "Remedial actions or solutions to fix the issue." }
            },
            required: ["symptom", "cause", "solution"]
          },
          description: "At least 3 typical issues or diseases this plant faces with visual identifiers and step-by-step cures."
        }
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
        "commonIssues"
      ]
    };
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: {
        parts: [imagePart, textPart]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema,
        systemInstruction: "You are a Master Botanist and Gardening Assistant. Identify plants accurately with standard nomenclature and provide practical care insights."
      }
    });
    const resultText = response.text;
    if (!resultText) {
      throw new Error("No data returned from Gemini identification model.");
    }
    const result = JSON.parse(resultText.trim());
    res.json(result);
  } catch (error) {
    console.error("Plant identification error: ", error);
    res.status(500).json({ error: error.message || "Failed to identify plant image." });
  }
});
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history, currentPlant } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }
    let systemInstruction = "You are a warm, nurturing Master Gardener and Botanical Expert. Provide concise, constructive, and highly practical gardening advice.";
    if (currentPlant) {
      systemInstruction += ` The user is currently seeking advice regarding a plant identified as "${currentPlant.plantName}" (${currentPlant.scientificName}). Incorporate specific knowledge of its care needs: ${JSON.stringify(currentPlant.careInstructions)} when responding.`;
    }
    const contents = [];
    if (history && Array.isArray(history)) {
      history.forEach((chatItem) => {
        contents.push({
          role: chatItem.role === "user" ? "user" : "model",
          parts: [{ text: chatItem.text }]
        });
      });
    }
    contents.push({
      role: "user",
      parts: [{ text: message }]
    });
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction,
        temperature: 0.7
      }
    });
    if (!response.text) {
      throw new Error("Empty response from advisor.");
    }
    res.json({ text: response.text });
  } catch (error) {
    console.error("Gardening chat error: ", error);
    res.status(500).json({ error: error.message || "Chat response failed." });
  }
});
async function configureServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Gardening Assistant server launched on http://0.0.0.0:${PORT}`);
  });
}
configureServer();
//# sourceMappingURL=server.cjs.map
