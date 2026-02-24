import { createClient } from '@supabase/supabase-js';
import { pipeline } from '@xenova/transformers';
import 'dotenv/config';

// 1. Setup Connections
const supabase = createClient(
    process.env.SUPABASE_URL, 
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function sync() {
    console.log("🔄 Checking for products with missing embeddings...");

    // 2. Find rows where embedding is NULL
    const { data: products, error } = await supabase
        .from('products')
        .select('id, description')
        .is('embedding', null);

    if (error) {
        console.error("❌ Database Error:", error);
        return;
    }

    if (!products || products.length === 0) {
        console.log("✅ All products already have embeddings!");
        return;
    }

    console.log(`💡 Found ${products.length} products to update. Starting now...`);

    // 3. Initialize the embedding engine
    const generateEmbedding = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');

    // 4. Loop and Update
    for (const product of products) {
        console.log(`  -> Processing ID: ${product.id}`);

        const output = await generateEmbedding(product.description, { 
            pooling: 'mean', 
            normalize: true 
        });
        const embedding = Array.from(output.data);

        const { error: updateError } = await supabase
            .from('products')
            .update({ 
                embedding: embedding,
                metadata: { category: "General", last_updated: new Date().toISOString() }
            })
            .eq('id', product.id);

        if (updateError) {
            console.error(`  ❌ Error updating ID ${product.id}:`, updateError.message);
        } else {
            console.log(`  ✅ ID ${product.id} updated successfully.`);
        }
    }

    console.log("\n🚀 All done! Your knowledge base is now fully synced.");
}

sync();