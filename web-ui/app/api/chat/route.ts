import { createClient } from '@supabase/supabase-js';
import { pipeline } from '@xenova/transformers';
import { Groq } from 'groq-sdk';
import { streamText } from 'ai';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    const latestMessage = messages[messages.length - 1].content;

    // 1. Setup Connections
    const supabase = createClient(
      process.env.SUPABASE_URL!, 
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    
    // Initialize the Groq client
    const client = new Groq({
      apiKey: process.env.GROQ_API_KEY,
    });

    // 2. RAG Logic: Generate Embedding & Search Supabase
    // Using Transformers.js to stay open-source
    const generateEmbedding = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    const output = await generateEmbedding(latestMessage, { pooling: 'mean', normalize: true });
    const questionEmbedding = Array.from(output.data);

    // Search your match_products SQL function
    const { data: products, error: rpcError } = await supabase.rpc('match_products', {
      query_embedding: questionEmbedding,
      match_threshold: 0.5,
      match_count: 3
    });

    if (rpcError) throw new Error(rpcError.message);

    const context = products?.length 
      ? products.map((p: any) => `Product: ${p.name} | Price: ₹${p.price} | SKU: ${p.sku} | Desc: ${p.description}`).join('\n')
      : "No products found in the database.";

    // 3. Call Groq API with streaming
    const response = await client.chat.completions.create({
      model: 'llama-3.1-8b-instant',
      messages: [
        {
          role: 'system',
          content: `You are chatbot, a professional AI Shopping Assistant. 
                   Instructions:
                   - Use this context to answer: ${context}
                   - If no products are found, help the user search for something else.
                   - If the user asks about something outside the knowledge base or context, reply "I don't know" and offer to help search.
                   - Be polite and concise.`,
        },
        ...messages,
      ],
      stream: true,
    });

    // 4. Create a readable stream from the response
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of response) {
            const content = chunk.choices[0]?.delta?.content || '';
            if (content) {
              controller.enqueue(new TextEncoder().encode(content));
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });

    // 5. Return the stream response
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error: any) {
    console.error("Chat Error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}