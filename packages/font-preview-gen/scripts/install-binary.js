const fs = require("fs");
const path = require("path");
const https = require("https");
const packageJson = require("../package.json");

// Config configuration
const REPO = "Electricitys/font-preview-gen";
const VERSION = packageJson.version; // Or "latest"

const PLATFORM_MAPPING = {
  win32: "windows",
  darwin: "macos",
  linux: "linux",
};

const ARCH_MAPPING = {
  x64: "amd64",
  arm64: "arm64",
};

const platform = PLATFORM_MAPPING[process.platform];
const arch = ARCH_MAPPING[process.arch];

if (!platform || !arch) {
  console.error(`❌ Unsupported system: ${process.platform} (${process.arch})`);
  process.exit(1);
}

const extension = process.platform === "win32" ? ".exe" : "";
const assetName = `font-gen-${VERSION}-${platform}-${arch}${extension}`;
const downloadUrl = `https://github.com/${REPO}/releases/download/v${VERSION}/${assetName}`;

const targetDir = path.join(__dirname, "../bin");
const targetPath = path.join(targetDir, `font-preview-gen${extension}`);

// Downloads file and handles 301/302 redirects from GitHub to AWS S3
function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { "User-Agent": "NodeJS-Installer" } }, (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          return downloadFile(res.headers.location, destPath)
            .then(resolve)
            .catch(reject);
        }

        if (res.statusCode !== 200) {
          return reject(
            new Error(`Failed to download binary: HTTP ${res.statusCode}`),
          );
        }

        const fileStream = fs.createWriteStream(destPath);
        res.pipe(fileStream);

        fileStream.on("finish", () => {
          fileStream.close();
          resolve();
        });
      })
      .on("error", (err) => {
        fs.unlink(destPath, () => {}); // Clean partial file
        reject(err);
      });
  });
}

async function main() {
  try {
    // 1. Check if the binary asset already exists at the target path
    if (fs.existsSync(targetPath)) {
      console.log(
        `ℹ️  Native binary already exists at ${targetPath}. Skipping download.`,
      );
      return;
    }

    // 2. Setup directory container if missing
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    console.log(`📥 Fetching native binary: ${platform}-${arch}...`);
    await downloadFile(downloadUrl, targetPath);
    console.log(`✅ Binary stored inside /bin`);

    // Ensure permissions on Unix environments
    if (process.platform !== "win32") {
      fs.chmodSync(targetPath, 0o755);
      console.log(`🔒 Set executable permissions (chmod +x)`);
    }
  } catch (error) {
    console.error(`❌ Binary installation failed:`, error.message);
    process.exit(1);
  }
}

main();
