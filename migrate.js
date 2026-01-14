const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');

// SET UP FFMPEG
ffmpeg.setFfmpegPath(ffmpegPath);

// ==========================================
// ⚠️ PASTE YOUR NEW FRESH TOKEN BELOW !!!
// ==========================================
const AUTH_TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJiNTAzMWNhNi03NTdjLTQ4MmUtYThhMC03N2YyN2RiNTQ2M2EiLCJpYXQiOjE3Njc3NjY0NjUsImV4cCI6MTc2Nzc2Njc2NSwidXNlciI6eyJpZCI6ImI1MDMxY2E2LTc1N2MtNDgyZS1hOGEwLTc3ZjI3ZGI1NDYzYSIsImFkZHJlc3MiOiIweDQ5M2Q5NjEzNjk2ODYyYTA0NmZmZmE0ZjI2NWRkM2YwODg0ZTJhMDYiLCJlbWFpbCI6Inlhc2h3YW50aC5yLjI2MTEwM0BnbWFpbC5jb20iLCJnZW5lcmF0ZWQiOnRydWV9fQ.taMzp8HDYNRWr3kW-ruqI85e-DkKzbLNJWGlfKsggeM";

// Your specific API URL
const API_URL = "https://auth-s3.lq8aye.easypanel.host/api/v1/s3/upload/form"; 

const INPUT_DIR = path.join(__dirname, 'videos');
const OUTPUT_DIR = path.join(__dirname, 'processed');

// Ensure output dir exists
if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// --- ROBUST THUMBNAIL GENERATOR ---
const generateThumbnail = (videoFilename) => {
    return new Promise((resolve, reject) => {
        const videoPath = path.join(INPUT_DIR, videoFilename);
        const thumbnailName = `${path.parse(videoFilename).name}-thumb.jpg`;
        const thumbnailPath = path.join(OUTPUT_DIR, thumbnailName);

        // If thumbnail exists, skip
        if (fs.existsSync(thumbnailPath)) return resolve(thumbnailPath);

        // Try to capture at 1 second. If fails, capture at 0 seconds.
        ffmpeg(videoPath)
            .screenshots({
                timestamps: ['1'], // Try 1s mark first
                filename: thumbnailName,
                folder: OUTPUT_DIR,
                size: '640x?' 
            })
            .on('end', () => resolve(thumbnailPath))
            .on('error', (err) => {
                console.log(`      ⚠️  1s seek failed for ${videoFilename}, trying Frame 0...`);
                // FALLBACK: Try frame 0
                ffmpeg(videoPath)
                    .screenshots({
                        timestamps: ['0'], // Frame 0
                        filename: thumbnailName,
                        folder: OUTPUT_DIR,
                        size: '640x?' 
                    })
                    .on('end', () => resolve(thumbnailPath))
                    .on('error', (fatalErr) => reject(fatalErr));
            });
    });
};

// --- UPLOAD FUNCTION ---
const uploadToS3 = async (filePath, mimeType) => {
    try {
        if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);

        const formData = new FormData();
        formData.append('file', fs.createReadStream(filePath));

        const response = await axios.post(API_URL, formData, {
            headers: {
                ...formData.getHeaders(),
                'Authorization': `Bearer ${AUTH_TOKEN}`
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity
        });

        // Handle your API response structure
        const data = response.data;
        if (data.cloudFrontUrl) return data.cloudFrontUrl;
        if (data.url) return data.url;
        if (data.fileUrl) return data.fileUrl;
        
        // Fallback for string response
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
const FILES_TO_PROCESS = [
    "GpuCore.mp4","V25.mp4"
];

const run = async () => {
    console.log("🚀 Starting Migration...");
    const results = {};

    for (const filename of FILES_TO_PROCESS) {
        const videoPath = path.join(INPUT_DIR, filename);
        if (!fs.existsSync(videoPath)) {
            console.warn(`⚠️ File missing: ${filename}`);
            continue;
        }

        console.log(`\nProcessing: ${filename}`);

        try {
            // 1. Generate Thumbnail
            process.stdout.write(`   📸 Generating thumbnail... `);
            const thumbPath = await generateThumbnail(filename);
            console.log("✅");

            // 2. Upload Video
            process.stdout.write(`   ⬆️  Uploading video... `);
            const isWebm = filename.endsWith('.webm');
            const videoUrl = await uploadToS3(videoPath, isWebm ? 'video/webm' : 'video/mp4');
            
            if (!videoUrl) {
                console.log("❌ Failed (Check Token)");
                continue;
            }
            console.log("✅");

            // 3. Upload Thumbnail
            process.stdout.write(`   ⬆️  Uploading thumbnail... `);
            const thumbUrl = await uploadToS3(thumbPath, 'image/jpeg');

            if (!thumbUrl) {
                console.log("❌ Failed");
                continue;
            }
            console.log("✅");

            if (videoUrl && thumbUrl) {
                results[path.parse(filename).name] = {
                    video: videoUrl,
                    thumbnail: thumbUrl
                };
            }
        } catch (err) {
            console.error(`   ❌ Critical Error:`, err);
        }
    }

    // Output the JSON map
    console.log("\n\n🎉 MIGRATION COMPLETE. COPY THIS JSON:");
    console.log(JSON.stringify(results, null, 2));
    
    fs.writeFileSync('url_map.json', JSON.stringify(results, null, 2));
};

run();