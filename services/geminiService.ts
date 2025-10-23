
import { GoogleGenAI } from "@google/genai";

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function generateAnswer(context: string, question: string): Promise<string> {
  const model = 'gemini-2.5-flash';
  
  const prompt = `
Context:
---
${context}
---

Based ONLY on the context provided above, please answer the following question. 
Your answer should be thorough and directly based on the information in the text.
If the answer cannot be found in the context, state that clearly. Do not use any external knowledge.

Question: ${question}
  `;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    console.error("Error generating answer from Gemini:", error);
    return "Sorry, I encountered an error while generating the answer. Please try again.";
  }
}
