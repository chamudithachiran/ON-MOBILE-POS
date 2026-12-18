const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const desktopDir = path.resolve(__dirname, "..");

const config = require(path.join(
    desktopDir, "package.json"
));

const {
    verifyUpdateManifest,
    verifyUpdateInstaller
} = require(path.join(
    desktopDir, "dist/main/update-verification.js"
));

async function main() {
    const version = config.version;

    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
        throw new Error("Invalid stable release version.");
    }

    if (config.build.appId !== "com.onmobile.pos") {
        throw new Error("Invalid application ID.");
    }

    const releaseDir = path.join(desktopDir, "release");

    const fileName = `ON-Mobile-POS-Setup-${version}.exe`;

    const installerPath = path.join(releaseDir, fileName);

    const manifestPath = path.join(
        releaseDir, "update-manifest.json"
    );

    const signaturePath = path.join(
        releaseDir, "update-manifest.sig"
    );

    if (
        fs.existsSync(manifestPath) ||
        fs.existsSync(signaturePath)
    ) {
        throw new Error("Existing signed release files detected. Overwriting prohibited.");
    }

    const info = fs.lstatSync(installerPath);

    if (
        !info.isFile() ||
        info.size <= 0 ||
        info.size > 2147483648
    ) {
        throw new Error("Invalid installer file.");
    }

    const keyPath = process.argv[2];

    if (!keyPath || !path.isAbsolute(keyPath)) {
        throw new Error("Absolute signing key path required.");
    }

    const hash = crypto.createHash("sha512");

    for await (const chunk of fs.createReadStream(installerPath)) {
        hash.update(chunk);
    }

    const manifest = {
        schemaVersion: 1,
        appId: config.build.appId,
        version,
        fileName,
        size: info.size,
        sha512: hash.digest("hex")
    };

    const bytes = Buffer.from(
        JSON.stringify(manifest, null, 2) + "\n",
        "utf8"
    );

    const passphrase = fs.readFileSync(0, "utf8")
        .replace(/\r?\n$/, "");

    const privateKey = crypto.createPrivateKey({
        key: fs.readFileSync(keyPath),
        format: "pem",
        passphrase
    });

    if (privateKey.asymmetricKeyType !== "ed25519") {
        throw new Error("Invalid signing key type.");
    }

    const signature = crypto.sign(
        null, bytes, privateKey
    );

    const verified = verifyUpdateManifest(
        bytes, signature, version
    );

    await verifyUpdateInstaller(
        installerPath, verified
    );

    let manifestCreated = false;
    let signatureCreated = false;

    try {
        fs.writeFileSync(manifestPath, bytes, {
            flag: "wx"
        });

        manifestCreated = true;

        fs.writeFileSync(signaturePath, signature, {
            flag: "wx"
        });

        signatureCreated = true;
    } catch (error) {
        if (manifestCreated) {
            fs.unlinkSync(manifestPath);
        }

        if (signatureCreated) {
            fs.unlinkSync(signaturePath);
        }

        throw error;
    }

    console.log("Release version:", version);
    console.log("Installer:", fileName);
    console.log("Installer size:", info.size);
    console.log("Manifest verification: PASS");
    console.log("Installer verification: PASS");
    console.log("Release signing: PASS");
}

main().catch(error => {
    console.error("Release signing failed:", error.message);
    process.exitCode = 1;
});