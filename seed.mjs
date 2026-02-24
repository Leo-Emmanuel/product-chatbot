import { createClient } from '@supabase/supabase-js';
import { pipeline } from '@xenova/transformers';
import fs from 'fs';
import 'dotenv/config';

// 1. Initialize Supabase Client using your .env keys
const supabase = createClient(
  process.env.SUPABASE_URL, 
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function seedProducts() {
  console.log("🚀 Starting Knowledge Base population...");

  try {
    // 2. Load the open-source embedding model (matches your 384-dim table)
    const generateEmbedding = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');

    // 3. Read your JSON product data
    const rawData = fs.readFileSync('./products.json');
    const products = JSON.parse(rawData);

    for (const product of products) {
      console.log(`📦 Processing: ${product.name}`);

      // 4. Generate the embedding from the description
      const output = await generateEmbedding(product.description, {
        pooling: 'mean',
        normalize: true,
      });
      
      const embedding = Array.from(output.data);

      // 5. Insert into Supabase
      const { error } = await supabase.from('products').insert({
        name: product.name,
        price: product.price,
        sku: product.sku,
        description: product.description,
        metadata: product.metadata,
        embedding: embedding
      });

      if (error) {
        console.error(`❌ Error inserting ${product.sku}:`, error.message);
      } else {
        console.log(`✅ ${product.sku} successfully uploaded with vector!`);
      }
    }
    console.log('\n✨ All done! Your Knowledge Base is now AI-ready.');
  } catch (err) {
    console.error("💥 Critical Error:", err);
  }
}

seedProducts();