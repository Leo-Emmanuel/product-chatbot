import { createClient } from '@supabase/supabase-js';
import { pipeline } from '@xenova/transformers';
import { ChatGroq } from "@langchain/groq";
import { PromptTemplate } from "@langchain/core/prompts";
import 'dotenv/config';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const model = new ChatGroq({ apiKey: process.env.GROQ_API_KEY, model: "llama-3.1-8b-instant" });

async function chatbot(userQuestion) {
  // 1. Generate embedding for the question
  const generateEmbedding = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  const output = await generateEmbedding(userQuestion, { pooling: 'mean', normalize: true });
  const questionEmbedding = Array.from(output.data);

  // 2. Retrieve relevant products from Supabase
  const { data: products, error } = await supabase.rpc('match_products', {
    query_embedding: questionEmbedding,
    match_threshold: 0.5, // Similarity threshold
    match_count: 3        // Top 3 results
  });

  if (error) return console.error("Retrieval Error:", error.message);

  // 3. Create Context from retrieved data
  const context = products.map(p => 
    `Product: ${p.name} | Price: ₹${p.price} | SKU: ${p.sku} | Description: ${p.description}`
  ).join('\n');

  // 4. Define the Prompt (The 4 Pillars: Role, Task, Context, Format)
  const template = `
    You are chatbot, a helpful and professional AI shopping assistant.
    
    Context from our product database:
    {context}
    
    User Question: {question}
    
    Instructions:
    - Use the context provided above to answer the question.
    - If the product isn't in the context, politely say you don't have that information.
    - Always end with a helpful next step (e.g., asking for size or color).
    - Be concise and friendly.
  `;

  const prompt = PromptTemplate.fromTemplate(template);
  const formattedPrompt = await prompt.format({ context, question: userQuestion });

  // 5. Generate Response
  const response = await model.invoke(formattedPrompt);
  console.log("\n🤖 chatbot:", response.content);
}

// Test it!
const question = process.argv[2] || "Show me some blue jackets under 3000";
chatbot(question);