const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');

// ==========================================
// ⚠️ PASTE YOUR NEW FRESH TOKEN BELOW !!!
// ==========================================
const AUTH_TOKEN = 
"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmNDBiNjhmMS01M2I4LTRhYjItOWQyMC0yMmQ4MzY2MzMzMGYiLCJpYXQiOjE3NjY5MjExMzEsImV4cCI6MTc2NjkyMTQzMSwidXNlciI6eyJpZCI6ImY0MGI2OGYxLTUzYjgtNGFiMi05ZDIwLTIyZDgzNjYzMzMwZiIsImFkZHJlc3MiOiIweGJkMjE0ZWRmZGNhY2QyNzQwZDdkM2YyYTQwZWE1ZTJlOGUwOTcyZGQiLCJlbWFpbCI6bnVsbCwiZ2VuZXJhdGVkIjpmYWxzZX19.37zXHOyZ0YO3TGni7xJGnDaHUCjyrmNkLibGh-Fe0z4";

// Your specific API URL
const API_URL = "https://auth-s3.lq8aye.easypanel.host/api/v1/s3/upload/form"; 

// Directory Setup
const INPUT_DIR = path.join(__dirname, 'S3_IMAGES');

// Ensure input dir exists (create it if not there so script doesn't crash)
if (!fs.existsSync(INPUT_DIR)) {
    fs.mkdirSync(INPUT_DIR, { recursive: true });
    console.log(`⚠️ Created '${INPUT_DIR}' folder. Please put your images there!`);
}

// --- HELPER: GET MIME TYPE ---
const getMimeType = (filename) => {
    const ext = path.extname(filename).toLowerCase();
    switch (ext) {
        case '.jpg':
        case '.jpeg': return 'image/jpeg';
        case '.png': return 'image/png';
        case '.webp': return 'image/webp';
        case '.svg': return 'image/svg+xml';
        case '.gif': return 'image/gif';
        default: return 'application/octet-stream';
    }
};

// --- UPLOAD FUNCTION ---
const uploadToS3 = async (filePath, filename) => {
    try {
        if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);

        const formData = new FormData();
        const mimeType = getMimeType(filename);
        
        formData.append('file', fs.createReadStream(filePath));

        const response = await axios.post(API_URL, formData, {
            headers: {
                ...formData.getHeaders(),
                'Authorization': `Bearer ${AUTH_TOKEN}`
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity
        });

        const data = response.data;
        // Handle various response structures
        if (data.cloudFrontUrl) return data.cloudFrontUrl;
        if (data.url) return data.url;
        if (data.fileUrl) return data.fileUrl;
        if (typeof data === 'string') return data;

        console.log("      ⚠️  Unknown API Response:", data);
        return null; 
    } catch (error) {
        const msg = error.response?.data?.message || error.message;
        console.error(`      ❌ Upload Error: ${msg}`);
        return null;
    }
};

// --- MAIN LIST ---
// List your images here, OR leave empty to scan the folder automatically
const FILES_TO_PROCESS = [
    "B3P4.jpg",
    // "logo.png",
    // "background.jpg"
];

const run = async () => {
    console.log("🚀 Starting Image Migration...");
    const results = {};

    // 1. If list is empty, scan directory automatically
    let files = FILES_TO_PROCESS;
    if (files.length === 0) {
        files = fs.readdirSync(INPUT_DIR).filter(file => {
            const ext = path.extname(file).toLowerCase();
            return ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif'].includes(ext);
        });
        if (files.length === 0) {
            console.log("❌ No images found in 'local_images' folder.");
            return;
        }
    }

    // 2. Process Loop
    for (const filename of files) {
        const imagePath = path.join(INPUT_DIR, filename);
        
        console.log(`\nProcessing: ${filename}`);

        try {
            process.stdout.write(`   ⬆️  Uploading image... `);
            const imageUrl = await uploadToS3(imagePath, filename);
            
            if (!imageUrl) {
                console.log("❌ Failed (Check Token)");
                continue;
            }
            console.log("✅");

            results[path.parse(filename).name] = imageUrl;

        } catch (err) {
            console.error(`   ❌ Critical Error:`, err);
        }
    }

    // Output the JSON map
    console.log("\n\n🎉 MIGRATION COMPLETE. COPY THIS JSON:");
    console.log(JSON.stringify(results, null, 2));
    
    fs.writeFileSync('image_map.json', JSON.stringify(results, null, 2));
    console.log("Saved to image_map.json");
};

run();