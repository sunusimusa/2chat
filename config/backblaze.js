const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");

const ALGORITHM = "AWS4-HMAC-SHA256";
const SERVICE = "s3";

function requiredEnv(name) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing required environment variable: ${name}`);
    return value;
}

function encodeRFC3986(value) {
    return encodeURIComponent(value).replace(/[!'()*]/g, char =>
        "%" + char.charCodeAt(0).toString(16).toUpperCase()
    );
}

function encodeObjectPath(value) {
    return String(value).split("/").map(encodeRFC3986).join("/");
}

function sha256(value) {
    return crypto.createHash("sha256").update(value).digest("hex");
}

function hmac(key, value, encoding) {
    return crypto.createHmac("sha256", key).update(value).digest(encoding);
}

function getConfig() {
    const endpoint = requiredEnv("B2_ENDPOINT").replace(/\/$/, "");
    const region = requiredEnv("B2_REGION");
    const bucket = requiredEnv("B2_BUCKET_NAME");
    const accessKeyId = process.env.B2_KEY_ID || requiredEnv("B2_APPLICATION_KEY_ID");
    const secretAccessKey = requiredEnv("B2_APPLICATION_KEY");
    const endpointUrl = new URL(endpoint);

    return {
        endpoint,
        host: endpointUrl.host,
        region,
        bucket,
        accessKeyId,
        secretAccessKey
    };
}

function getSigningKey(secret, dateStamp, region) {
    const dateKey = hmac("AWS4" + secret, dateStamp);
    const regionKey = hmac(dateKey, region);
    const serviceKey = hmac(regionKey, SERVICE);
    return hmac(serviceKey, "aws4_request");
}

function getAmzDate(date) {
    return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

function getCanonicalUri(bucket, key) {
    return "/" + encodeRFC3986(bucket) + "/" + encodeObjectPath(key);
}

async function sha256File(filePath) {
    const hash = crypto.createHash("sha256");
    for await (const chunk of fs.createReadStream(filePath)) {
        hash.update(chunk);
    }
    return hash.digest("hex");
}

function makeB2ObjectKey(folder, originalName) {
    const extension = String(originalName || "").match(/\.[a-zA-Z0-9]{1,8}$/)?.[0]?.toLowerCase() || "";
    const safeFolder = String(folder || "2chat/media").replace(/^\/+|\/+$/g, "");
    return safeFolder + "/" + crypto.randomUUID() + extension;
}

function b2MediaKey(key) {
    return "b2://" + String(key).replace(/^\/+/, "");
}

async function uploadBufferToB2(buffer, contentType, key, options = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error("A non-empty media buffer is required for Backblaze B2.");
    }
    const config = getConfig();
    const payloadHash = sha256(buffer);
    const metadataHash = typeof options.sha256 === "string" ? options.sha256.toLowerCase() : "";
    if (metadataHash && (!/^[a-f0-9]{64}$/.test(metadataHash) || metadataHash !== payloadHash)) {
        throw new Error("Backblaze metadata checksum must match the uploaded buffer.");
    }
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const canonicalUri = getCanonicalUri(config.bucket, key);
    const headers = {
        "content-type": contentType || "application/octet-stream",
        host: config.host,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate
    };
    if (metadataHash) headers["x-amz-meta-sha256"] = metadataHash;
    const signedHeaders = Object.keys(headers).sort().join(";");
    const canonicalHeaders = Object.keys(headers).sort()
        .map(name => name + ":" + String(headers[name]).trim() + "\n").join("");
    const credentialScope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalRequest = ["PUT", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const stringToSign = [ALGORITHM, amzDate, credentialScope, sha256(canonicalRequest)].join("\n");
    const signature = hmac(getSigningKey(config.secretAccessKey, dateStamp, config.region), stringToSign, "hex");
    const authorization = ALGORITHM + " Credential=" + config.accessKeyId + "/" + credentialScope +
        ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
    const requestHeaders = {
        "Content-Type": headers["content-type"],
        "Content-Length": String(buffer.length),
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authorization
    };
    if (metadataHash) requestHeaders["x-amz-meta-sha256"] = metadataHash;
    const response = await fetch(config.endpoint + canonicalUri, {
        method: "PUT",
        headers: requestHeaders,
        body: buffer,
        signal: AbortSignal.timeout(9 * 60 * 1000)
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error("Backblaze B2 upload failed (" + response.status + "): " + detail.slice(0, 500));
    }
    return b2MediaKey(key);
}


async function uploadFileToB2(filePath, contentType, key, options = {}) {
        key.split("/").some(part => !part || part === "." || part === "..") || key.includes("\\")) {
        throw new Error("Invalid Backblaze object key.");
    }
    const config = getConfig();
    const stats = await fsp.stat(filePath);
    if (!stats.isFile() || stats.size <= 0) throw new Error("A non-empty media file is required for Backblaze B2.");
    const payloadHash = await sha256File(filePath);
    const metadataHash = typeof options.sha256 === "string" ? options.sha256.toLowerCase() : payloadHash;
    if (!/^[a-f0-9]{64}$/.test(metadataHash) || metadataHash !== payloadHash) {
        throw new Error("Backblaze metadata checksum must match the uploaded file.");
    }
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const canonicalUri = getCanonicalUri(config.bucket, key);
    const headers = {
        "content-type": contentType || "application/octet-stream",
        host: config.host,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        "x-amz-meta-sha256": metadataHash
    };
    const signedHeaders = Object.keys(headers).sort().join(";");
    const canonicalHeaders = Object.keys(headers).sort()
        .map(name => name + ":" + String(headers[name]).trim() + "\n").join("");
    const scope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalRequest = ["PUT", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const stringToSign = [ALGORITHM, amzDate, scope, sha256(canonicalRequest)].join("\n");
    const signature = hmac(getSigningKey(config.secretAccessKey, dateStamp, config.region), stringToSign, "hex");
    const authorization = ALGORITHM + " Credential=" + config.accessKeyId + "/" + scope +
        ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
    const response = await fetch(config.endpoint + canonicalUri, {
        method: "PUT",
        headers: {
            "Content-Type": headers["content-type"],
            "Content-Length": String(stats.size),
            "x-amz-content-sha256": payloadHash,
            "x-amz-date": amzDate,
            "x-amz-meta-sha256": metadataHash,
            Authorization: authorization
        },
        body: fs.createReadStream(filePath),
        duplex: "half",
        signal: AbortSignal.timeout(9 * 60 * 1000)
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error("Backblaze B2 upload failed (" + response.status + "): " + detail.slice(0, 500));
    }
    return b2MediaKey(key);
}

async function headB2Object(key) {
        key.split("/").some(part => !part || part === "." || part === "..") || key.includes("\\")) {
        throw new Error("Invalid Backblaze object key.");
    }
    const config = getConfig();
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256("");
    const canonicalUri = getCanonicalUri(config.bucket, key);
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalHeaders =
        "host:" + config.host + "\n" +
        "x-amz-content-sha256:" + payloadHash + "\n" +
        "x-amz-date:" + amzDate + "\n";
    const credentialScope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalRequest = ["HEAD", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const stringToSign = [ALGORITHM, amzDate, credentialScope, sha256(canonicalRequest)].join("\n");
    const signature = hmac(getSigningKey(config.secretAccessKey, dateStamp, config.region), stringToSign, "hex");
    const authorization = ALGORITHM + " Credential=" + config.accessKeyId + "/" + credentialScope +
        ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
    const response = await fetch(config.endpoint + canonicalUri, {
        method: "HEAD",
        headers: {
            "x-amz-content-sha256": payloadHash,
            "x-amz-date": amzDate,
            Authorization: authorization
        },
        signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
        throw new Error("Backblaze B2 object verification failed (" + response.status + ").");
    }
    const bytes = Number(response.headers.get("content-length"));
    const contentType = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const checksum = String(response.headers.get("x-amz-meta-sha256") || "").toLowerCase();
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || !contentType || !/^[a-f0-9]{64}$/.test(checksum)) {
        throw new Error("Backblaze B2 object verification returned incomplete metadata.");
    }
    return { bytes, contentType, sha256: checksum };
}


/**
 * Verify that the configured B2 bucket is reachable with the current
 * credentials. This performs a signed HEAD request only; it creates,
 * uploads, lists, or deletes no objects.
 */
async function verifyB2BucketAccess() {
    const config = getConfig();
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256("");
    const canonicalUri = "/" + encodeRFC3986(config.bucket);
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalHeaders =
        "host:" + config.host + "\n" +
        "x-amz-content-sha256:" + payloadHash + "\n" +
        "x-amz-date:" + amzDate + "\n";
    const scope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalRequest = ["HEAD", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
    const stringToSign = [ALGORITHM, amzDate, scope, sha256(canonicalRequest)].join("\n");
    const signature = hmac(getSigningKey(config.secretAccessKey, dateStamp, config.region), stringToSign, "hex");
    const authorization = ALGORITHM + " Credential=" + config.accessKeyId + "/" + scope +
        ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
    const response = await fetch(config.endpoint + canonicalUri, {
        method: "HEAD",
        headers: {
            "x-amz-content-sha256": payloadHash,
            "x-amz-date": amzDate,
            Authorization: authorization
        },
        signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
        throw new Error("Backblaze B2 bucket access check failed (" + response.status + ").");
    }
    return { reachable: true, bucket: config.bucket, region: config.region };
}

async function resolveB2Media(value) {
    if (typeof value !== "string" || !value.startsWith("b2://")) return value;
    return createB2SignedDownloadUrl(value.slice(5));
}

function resolveB2MediaDeep(value) {
    if (typeof value === "string" && value.startsWith("b2://")) {
        return createB2SignedDownloadUrl(value.slice(5));
    }
    if (!value || typeof value !== "object") return value;
    if (value instanceof Date || Buffer.isBuffer(value) || typeof value.toHexString === "function") return value;
    if (Array.isArray(value)) return value.map(resolveB2MediaDeep);
    const source = typeof value.toObject === "function" ? value.toObject() : value;
    return Object.fromEntries(Object.entries(source).map(([key, item]) =>
        [key, resolveB2MediaDeep(item)]
    ));
}

async function uploadVideoToB2(filePath, contentType, key) {
    const config = getConfig();
    const fileStats = await fsp.stat(filePath);
    const payloadHash = await sha256File(filePath);
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const canonicalUri = getCanonicalUri(config.bucket, key);

    const headers = {
        "content-type": contentType || "application/octet-stream",
        host: config.host,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate
    };

    const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
    const canonicalHeaders = Object.keys(headers).sort()
        .map(name => name + ":" + String(headers[name]).trim() + "\n")
        .join("");
    const credentialScope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalRequest = [
        "PUT",
        canonicalUri,
        "",
        canonicalHeaders,
        signedHeaders,
        payloadHash
    ].join("\n");
    const stringToSign = [
        ALGORITHM,
        amzDate,
        credentialScope,
        sha256(canonicalRequest)
    ].join("\n");
    const signature = hmac(
        getSigningKey(config.secretAccessKey, dateStamp, config.region),
        stringToSign,
        "hex"
    );

    const authorization = ALGORITHM +
        " Credential=" + config.accessKeyId + "/" + credentialScope +
        ", SignedHeaders=" + signedHeaders +
        ", Signature=" + signature;

    const startedAt = Date.now();
    console.log(
        "B2 SHORT UPLOAD START:",
        "bytes=" + fileStats.size,
        "key=" + key
    );

    const response = await fetch(config.endpoint + canonicalUri, {
        method: "PUT",
        headers: {
            "Content-Type": headers["content-type"],
            "Content-Length": String(fileStats.size),
            "x-amz-content-sha256": payloadHash,
            "x-amz-date": amzDate,
            Authorization: authorization
        },
        // Stream the temp file to B2 instead of copying the entire video into RAM.
        body: fs.createReadStream(filePath),
        duplex: "half",
        // Fail with a useful backend log instead of leaving the request hanging.
        signal: AbortSignal.timeout(9 * 60 * 1000)
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error("Backblaze B2 upload failed (" + response.status + "): " + detail.slice(0, 500));
    }

    console.log(
        "B2 SHORT UPLOAD COMPLETE:",
        "bytes=" + fileStats.size,
        "durationMs=" + (Date.now() - startedAt),
        "key=" + key
    );

    return key;
}

function createB2SignedDownloadUrl(key, expiresInSeconds = 21600) {
    const config = getConfig();
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";
    const canonicalUri = getCanonicalUri(config.bucket, key);

    const query = [
        ["X-Amz-Algorithm", ALGORITHM],
        ["X-Amz-Credential", config.accessKeyId + "/" + credentialScope],
        ["X-Amz-Date", amzDate],
        ["X-Amz-Expires", String(expiresInSeconds)],
        ["X-Amz-SignedHeaders", "host"]
    ].map(([name, value]) => [encodeRFC3986(name), encodeRFC3986(value)])
     .sort((a, b) => a[0].localeCompare(b[0]))
     .map(([name, value]) => name + "=" + value)
     .join("&");

    const canonicalRequest = [
        "GET",
        canonicalUri,
        query,
        "host:" + config.host + "\n",
        "host",
        "UNSIGNED-PAYLOAD"
    ].join("\n");

    const stringToSign = [
        ALGORITHM,
        amzDate,
        credentialScope,
        sha256(canonicalRequest)
    ].join("\n");

    const signature = hmac(
        getSigningKey(config.secretAccessKey, dateStamp, config.region),
        stringToSign,
        "hex"
    );

    return config.endpoint + canonicalUri + "?" + query + "&X-Amz-Signature=" + signature;
}

async function deleteVideoFromB2(key) {
    if (typeof key !== "string" || !key.startsWith("2chat/") ||
        key.split("/").some(part => !part || part === "." || part === "..") || key.includes("\\")) {
        throw new Error("Invalid Backblaze media key.");
    }
    const config = getConfig();
    const now = new Date();
    const amzDate = getAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256("");
    const canonicalUri = getCanonicalUri(config.bucket, key);
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalHeaders =
        "host:" + config.host + "\n" +
        "x-amz-content-sha256:" + payloadHash + "\n" +
        "x-amz-date:" + amzDate + "\n";
    const credentialScope = dateStamp + "/" + config.region + "/" + SERVICE + "/aws4_request";

    const canonicalRequest = [
        "DELETE",
        canonicalUri,
        "",
        canonicalHeaders,
        signedHeaders,
        payloadHash
    ].join("\n");

    const stringToSign = [
        ALGORITHM,
        amzDate,
        credentialScope,
        sha256(canonicalRequest)
    ].join("\n");

    const signature = hmac(
        getSigningKey(config.secretAccessKey, dateStamp, config.region),
        stringToSign,
        "hex"
    );

    const authorization = ALGORITHM +
        " Credential=" + config.accessKeyId + "/" + credentialScope +
        ", SignedHeaders=" + signedHeaders +
        ", Signature=" + signature;

    const response = await fetch(config.endpoint + canonicalUri, {
        method: "DELETE",
        headers: {
            "x-amz-content-sha256": payloadHash,
            "x-amz-date": amzDate,
            Authorization: authorization
        }
    });

    if (!response.ok && response.status !== 404) {
        const detail = await response.text().catch(() => "");
        throw new Error("Backblaze B2 delete failed (" + response.status + "): " + detail.slice(0, 500));
    }
}

async function addPlaybackUrls(items) {
    const list = Array.isArray(items) ? items : [items];
    const mapped = await Promise.all(list.map(async item => {
        if (!item) return item;
        const video = typeof item.toObject === "function" ? item.toObject() : { ...item };

        if (video.videoStorage === "backblaze" && video.video) {
            const key = video.video.startsWith("b2://") ? video.video.slice(5) : video.video;
            video.video = createB2SignedDownloadUrl(key);
        }

        return video;
    }));

    return Array.isArray(items) ? mapped : mapped[0];
}

module.exports = {
    uploadVideoToB2,
    uploadBufferToB2,
    uploadFileToB2,
    headB2Object,
    verifyB2BucketAccess,
    b2MediaKey,
    makeB2ObjectKey,
    resolveB2Media,
    resolveB2MediaDeep,
    createB2SignedDownloadUrl,
    deleteVideoFromB2,
    addPlaybackUrls
};
