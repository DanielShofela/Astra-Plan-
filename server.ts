import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini client using server-only process.env.GEMINI_API_KEY
// Add AI Studio custom agent header for telemetry
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

/**
 * Endpoint to plan a project automatically using Gemini 3.5 Flash
 */
app.post("/api/plan-project", async (req, res) => {
  try {
    const { name, description, category, priority, deadline, userSettings, otherProjectsCount } = req.body;

    if (!name || !description) {
      return res.status(400).json({ error: "Le nom et la description du projet sont requis." });
    }

    const systemInstruction = `
      Tu es un Chef de Projet IA expert. Ton rôle est de découper un projet en grandes étapes et sous-tâches logiques, réalistes et prêtes pour la planification.
      Sois extrêmement structuré, réaliste sur les durées de travail (pas de surcharge), et estime correctement la difficulté et les dépendances.
      Fournis une liste ordonnée d'étapes de projet sous format JSON structuré.
      Chaque tâche doit être dépendante uniquement de tâches de rang inférieur (par exemple, la tâche d'indice 1 peut dépendre de la tâche d'indice 0).
      Les durées des tâches doivent être en minutes (entre 30 et 180 minutes par tâche).
    `;

    const prompt = `
      Analyse le projet suivant et génère le plan d'action optimal :
      - Nom du projet : ${name}
      - Description : ${description}
      - Catégorie : ${category || "Général"}
      - Priorité : ${priority || "medium"}
      - Date limite : ${deadline || "Non définie"}
      - Nombre d'autres projets actifs : ${otherProjectsCount || 0}
      - Profil utilisateur : ${userSettings?.name || "Utilisateur"} (Heure de réveil: ${userSettings?.fixedHours?.wakeTime || "07:00"}, Heure de coucher: ${userSettings?.fixedHours?.sleepTime || "23:00"})

      Découpe ce projet en un ensemble de 4 à 8 tâches ordonnées et réalistes.
      Assigne pour chaque tâche :
      1. Un titre clair et orienté action.
      2. Une description précise.
      3. Une durée estimée réaliste en minutes (par ex. 60, 90, 120, 180).
      4. Un niveau de difficulté ('easy', 'medium', 'hard').
      5. Les dépendances éventuelles (liste d'indices temporaires des tâches dont elle dépend, ex: [0] pour dépendre de la première tâche).
      6. Le livrable attendu.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            objectiveSummary: {
              type: Type.STRING,
              description: "Résumé synthétique de l'objectif final du projet."
            },
            estimatedTotalHours: {
              type: Type.INTEGER,
              description: "Estimation globale du temps nécessaire en heures."
            },
            tasks: {
              type: Type.ARRAY,
              description: "La liste ordonnée des tâches générées.",
              items: {
                type: Type.OBJECT,
                properties: {
                  tempId: {
                    type: Type.INTEGER,
                    description: "Indice temporaire unique (0, 1, 2, ...) pour gérer les dépendances."
                  },
                  title: { type: Type.STRING, description: "Nom concis et professionnel de la tâche." },
                  description: { type: Type.STRING, description: "Description détaillée et directives d'exécution." },
                  durationMinutes: { type: Type.INTEGER, description: "Durée estimée de la session de travail en minutes (ex: 90)." },
                  difficulty: { 
                    type: Type.STRING, 
                    description: "Niveau de difficulté.",
                    enum: ["easy", "medium", "hard"]
                  },
                  tempDependencies: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                    description: "Liste des tempId dont dépend cette tâche."
                  },
                  deliverables: { type: Type.STRING, description: "Livrable ou preuve de finalisation de cette étape." }
                },
                required: ["tempId", "title", "description", "durationMinutes", "difficulty", "tempDependencies", "deliverables"]
              }
            }
          },
          required: ["objectiveSummary", "estimatedTotalHours", "tasks"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Erreur Gemini api /api/plan-project:", error);
    res.status(500).json({ error: "Une erreur est survenue lors de l'analyse IA. Veuillez réessayer.", details: error.message });
  }
});

/**
 * Endpoint to analyze a captured brain dump idea using Gemini 3.5 Flash
 */
app.post("/api/analyze-idea", async (req, res) => {
  try {
    const { text, source } = req.body;

    if (!text) {
      return res.status(400).json({ error: "Le texte de l'idée est requis." });
    }

    const systemInstruction = `
      Tu es un Assistant de Réflexion et d'Idéation IA. Ton rôle est d'analyser une idée brute (issue de notes écrites, vocales ou d'images/urls) pour l'organiser de manière structurée.
      Fournis les informations suivantes sous format JSON structuré :
      1. Un titre court, percutant et clair.
      2. Un résumé de 2 à 3 phrases.
      3. Une liste de 2 à 5 mots-clés/tags pertinents.
      4. Une catégorie principale (ex: "Technologie", "Maison", "Cuisine", "Travail", "Loisir", etc.).
      5. Un niveau d'importance ('high', 'medium', 'low').
      6. Un niveau d'urgence ('high', 'medium', 'low').
      7. Le type le plus adapté parmi la liste autorisée suivante : 'Projet', 'Idée', 'Objectif', 'Note', 'Réflexion', 'Business', 'Formation', 'Lecture', 'Spiritualité', 'Personnel', 'Travail', 'Marketing', 'Développement', 'Autre'.
    `;

    const prompt = `
      Analyse cette idée : "${text}"
      Source de l'idée : "${source || 'text'}"

      Retourne la structure JSON avec title, summary, tags, category, importance, urgency, type.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Un titre court et explicite pour cette idée." },
            summary: { type: Type.STRING, description: "Un résumé synthétique de l'idée." },
            tags: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "2 à 5 tags en minuscules."
            },
            category: { type: Type.STRING, description: "Une catégorie générale adaptée." },
            importance: { type: Type.STRING, enum: ["high", "medium", "low"] },
            urgency: { type: Type.STRING, enum: ["high", "medium", "low"] },
            type: { 
              type: Type.STRING, 
              enum: [
                'Projet', 'Idée', 'Objectif', 'Note', 'Réflexion', 'Business', 
                'Formation', 'Lecture', 'Spiritualité', 'Personnel', 'Travail', 
                'Marketing', 'Développement', 'Autre'
              ] 
            }
          },
          required: ["title", "summary", "tags", "category", "importance", "urgency", "type"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Erreur Gemini api /api/analyze-idea:", error);
    res.status(500).json({ error: "Une erreur est survenue lors de l'analyse de l'idée.", details: error.message });
  }
});

/**
 * Endpoint to compare a new idea with existing ones to find semantical similarities and suggestions
 */
app.post("/api/compare-ideas", async (req, res) => {
  try {
    const { newIdea, existingIdeas } = req.body;

    if (!newIdea || !existingIdeas || !Array.isArray(existingIdeas)) {
      return res.status(400).json({ error: "L'idée et la liste d'idées existantes sont requises." });
    }

    const trimmedExisting = existingIdeas.slice(0, 40).map(i => ({
      id: i.id,
      title: i.aiAnalysis?.title || "Sans titre",
      summary: i.aiAnalysis?.summary || i.text.slice(0, 100),
      type: i.aiAnalysis?.type || "Idée"
    }));

    if (trimmedExisting.length === 0) {
      return res.json({ suggestions: [] });
    }

    const systemInstruction = `
      Tu es un Assistant d'Organisation d'Idées IA. Ton rôle est de comparer une nouvelle idée avec une liste d'idées préexistantes.
      Si la nouvelle idée est sémantiquement proche de certaines idées existantes, propose des actions adaptées :
      - 'merge' (fusionner) : si l'idée est pratiquement identique ou complète une idée existante.
      - 'folder' (créer un dossier/regroupement) : si elles partagent un thème fort très précis.
      - 'project' (créer un projet ou l'ajouter à un projet existant) : si elle se prête à devenir un plan d'action commun.
      Fournis une liste de suggestions contenant le type de suggestion, les ID des idées concernées, et un titre explicatif en français.
    `;

    const prompt = `
      Nouvelle idée :
      - Titre : ${newIdea.aiAnalysis?.title || "Sans titre"}
      - Résumé/Contenu : ${newIdea.aiAnalysis?.summary || newIdea.text}

      Idées existantes :
      ${JSON.stringify(trimmedExisting)}

      Analyse s'il y a des liens sémantiques forts et propose des suggestions. Retourne un format JSON contenant une liste de suggestions ("suggestions").
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              description: "Suggestions de regroupement ou d'actions si sémantiquement proches.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, enum: ["merge", "folder", "project", "ignore"] },
                  relatedIdeaIds: { 
                    type: Type.ARRAY, 
                    items: { type: Type.STRING },
                    description: "Les ID des idées existantes qui sont proches."
                  },
                  explanation: { type: Type.STRING, description: "Explication claire en français de pourquoi ce regroupement." },
                  proposedTitle: { type: Type.STRING, description: "Un titre proposé pour la fusion ou le dossier." }
                },
                required: ["type", "relatedIdeaIds", "explanation", "proposedTitle"]
              }
            }
          },
          required: ["suggestions"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Erreur Gemini api /api/compare-ideas:", error);
    res.status(500).json({ error: "Une erreur est survenue lors de la comparaison des idées.", details: error.message });
  }
});

/**
 * Endpoint for conversational search and analysis of ideas
 */
app.post("/api/chat-ideas", async (req, res) => {
  try {
    const { message, ideas } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Le message est vide." });
    }

    const trimmedIdeas = (ideas || []).map((i: any) => ({
      id: i.id,
      text: i.text,
      createdAt: i.createdAt,
      status: i.status,
      title: i.aiAnalysis?.title || "",
      summary: i.aiAnalysis?.summary || "",
      category: i.aiAnalysis?.category || "",
      tags: i.aiAnalysis?.tags || [],
      importance: i.aiAnalysis?.importance || "",
      urgency: i.aiAnalysis?.urgency || "",
      type: i.aiAnalysis?.type || ""
    }));

    const systemInstruction = `
      Tu es un Assistant de Recherche et d'Analyse d'Idées IA. Ton but est de répondre aux questions de l'utilisateur concernant sa boîte à idées (Brain Dump / Inbox).
      Tu dois analyser le message de l'utilisateur, trouver les idées pertinentes de sa liste, et lui répondre de manière synthétique et bienveillante en français.
      En plus de ta réponse textuelle, tu dois retourner une liste des IDs des idées correspondantes ("matchingIdeaIds") pour que l'interface puisse les filtrer ou les mettre en valeur.

      Exemples de demandes :
      - "Montre-moi toutes mes idées sur l'intelligence artificielle." -> Filtrer sur le thème de l'IA, lister les titres de ces idées et retourner leurs IDs.
      - "Quelles idées peuvent devenir un projet ?" -> Filtrer les idées de type "Idée", "Objectif" ou "Business" avec une importance élevée, etc.
      - "Quelles idées n'ont pas été relues ?" -> Trouver les idées à l'état 'unprocessed' (non traitées).
    `;

    const prompt = `
      Message de l'utilisateur : "${message}"

      Boîte à idées actuelle :
      ${JSON.stringify(trimmedIdeas)}

      Réponds de manière claire et structurée sous format JSON avec "messageText" and "matchingIdeaIds".
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            messageText: { type: Type.STRING, description: "La réponse textuelle en français rédigée par l'IA." },
            matchingIdeaIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "La liste des IDs d'idées qui correspondent le mieux à la demande."
            }
          },
          required: ["messageText", "matchingIdeaIds"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Erreur Gemini api /api/chat-ideas:", error);
    res.status(500).json({ error: "Une erreur est survenue lors de l'échange.", details: error.message });
  }
});

/**
 * Integrated Chat Assistant Endpoint
 * Helps users quickly reschedule, reduce workloads, or inject tasks dynamically
 */
app.post("/api/chat-assistant", async (req, res) => {
  try {
    const { message, activeProjects, pendingTasks, userSettings } = req.body;

    if (!message) {
      return res.status(400).json({ error: "Le message est vide." });
    }

    const systemInstruction = `
      Tu es l'Assistant IA Chef de Projet intégré à l'application. Ton rôle est de conseiller l'utilisateur et de générer des actions concrètes sur son planning.
      L'utilisateur peut te dire :
      - "Je suis fatigué aujourd'hui" -> Propose de réduire la charge quotidienne. Action: "reduce_load" avec un facteur (ex: diviser par 2 les heures de travail autorisées aujourd'hui ou demain, ou diviser la durée des tâches d'aujourd'hui).
      - "Je pars trois jours" / "Je pars en vacances du YYYY-MM-DD au YYYY-MM-DD" -> Propose de bloquer ces jours et de replanifier. Action: "reschedule" avec les dates à vider ou à bloquer.
      - "Je veux finir ce projet plus vite" -> Propose d'augmenter la charge autorisée par jour. Action: "speed_up" pour un projet spécifique.
      - "Ajoute une étape..." -> Propose de créer une tâche spécifique. Action: "add_task".

      Fournis TOUJOURS une réponse contenant :
      1. Un message textuel de soutien et de conseil bienveillant et professionnel en français.
      2. Une liste d'actions suggérées ("suggestedActions") à exécuter sur le frontend.
    `;

    const prompt = `
      L'utilisateur dit : "${message}"

      Contexte actuel :
      - Utilisateur : ${userSettings?.name || "Utilisateur"}
      - Nombre de projets actifs : ${activeProjects?.length || 0}
      - Liste des projets : ${JSON.stringify(activeProjects?.map((p: any) => ({ id: p.id, name: p.name, priority: p.priority })) || [])}
      - Tâches à faire : ${JSON.stringify(pendingTasks?.map((t: any) => ({ id: t.id, title: t.title, scheduledDate: t.scheduledDate, durationMinutes: t.durationMinutes })) || [])}
      
      Analyse ce message et réponds sous format JSON structuré avec "messageText" et "suggestedActions".
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            messageText: {
              type: Type.STRING,
              description: "Le texte de réponse en français, bienveillant et orienté solution."
            },
            suggestedActions: {
              type: Type.ARRAY,
              description: "Liste des actions détectées à proposer à l'utilisateur.",
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    enum: ["reduce_load", "reschedule", "speed_up", "add_task"]
                  },
                  label: {
                    type: Type.STRING,
                    description: "Libellé lisible par l'utilisateur pour le bouton d'action (ex: 'Réduire de moitié la charge de travail aujourd'hui')"
                  },
                  payload: {
                    type: Type.OBJECT,
                    description: "Les arguments optionnels requis par l'action (ex: { days: 3 }, { projectId: 'xxx', targetHours: 6 }).",
                    properties: {
                      days: { type: Type.INTEGER },
                      factor: { type: Type.NUMBER },
                      startDate: { type: Type.STRING },
                      endDate: { type: Type.STRING },
                      projectId: { type: Type.STRING },
                      taskTitle: { type: Type.STRING },
                      taskDuration: { type: Type.INTEGER }
                    }
                  }
                },
                required: ["type", "label", "payload"]
              }
            }
          },
          required: ["messageText", "suggestedActions"]
        }
      }
    });

    const parsedData = JSON.parse(response.text || "{}");
    res.json(parsedData);

  } catch (error: any) {
    console.error("Erreur Gemini api /api/chat-assistant:", error);
    res.status(500).json({ error: "Une erreur est survenue.", details: error.message });
  }
});

/**
 * Serve Client-Side Vite Assets & Handle SPA Fallbacks
 */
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
    console.log(`[Planner Server] Serveur démarré sur http://localhost:${PORT}`);
  });
}

startServer();
