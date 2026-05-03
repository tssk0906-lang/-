"use strict";

const fileInput = document.getElementById("fileInput");
const selectButton = document.getElementById("selectButton");
const exportButton = document.getElementById("exportButton");
const thumbGrid = document.getElementById("thumbGrid");
const emptyState = document.getElementById("emptyState");
const statusText = document.getElementById("status");
const qualityInput = document.getElementById("qualityInput");
const qualityValue = document.getElementById("qualityValue");

let selectedFiles = [];
let objectUrls = [];

const encoder = new TextEncoder();

function setStatus(message) {
  statusText.textContent = message;
}

function revokeObjectUrls() {
  for (const url of objectUrls) {
    URL.revokeObjectURL(url);
  }
  objectUrls = [];
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function safeBaseName(filename) {
  const stem = filename.replace(/\.[^/.]+$/, "") || "image";
  return stem.replace(/[\\/:*?"<>|]/g, "_").trim() || "image";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function getBorderColor() {
  return document.querySelector("input[name='borderColor']:checked").value;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name} を読み込めませんでした。`));
    };
    img.src = url;
  });
}

function canvasToJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("JPG変換に失敗しました。"));
        }
      },
      "image/jpeg",
      quality
    );
  });
}

async function squareImageToJpeg(file, color, qualityPercent) {
  const img = await readImage(file);
  const side = Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;

  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = color === "black" ? "#000000" : "#ffffff";
  ctx.fillRect(0, 0, side, side);

  const left = Math.floor((side - img.naturalWidth) / 2);
  const top = Math.floor((side - img.naturalHeight) / 2);
  ctx.drawImage(img, left, top);

  return canvasToJpeg(canvas, qualityPercent / 100);
}

async function makePreviewUrl(file, color) {
  const img = await readImage(file);
  const previewSize = 360;
  const side = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = previewSize / side;
  const drawWidth = Math.round(img.naturalWidth * scale);
  const drawHeight = Math.round(img.naturalHeight * scale);
  const left = Math.floor((previewSize - drawWidth) / 2);
  const top = Math.floor((previewSize - drawHeight) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = previewSize;
  canvas.height = previewSize;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = color === "black" ? "#000000" : "#ffffff";
  ctx.fillRect(0, 0, previewSize, previewSize);
  ctx.drawImage(img, left, top, drawWidth, drawHeight);

  return canvas.toDataURL("image/jpeg", 0.9);
}

function makeThumbCard(file, color) {
  const card = document.createElement("article");
  card.className = "thumb-card";

  const box = document.createElement("div");
  box.className = "thumb-box";

  const img = document.createElement("img");
  img.alt = `${file.name} のサムネイル`;

  const name = document.createElement("div");
  name.className = "thumb-name";
  name.textContent = file.name;
  name.title = file.name;

  const info = document.createElement("div");
  info.className = "thumb-info";
  info.textContent = formatBytes(file.size);

  readImage(file)
    .then((loaded) => {
      const w = loaded.naturalWidth;
      const h = loaded.naturalHeight;
      const padding = w > h ? "上下" : h > w ? "左右" : "不要";
      info.textContent = `${w} x ${h}px / 枠: ${padding}`;
      return makePreviewUrl(file, color);
    })
    .then((url) => {
      img.src = url;
    })
    .catch((error) => {
      info.textContent = error.message;
    });

  box.appendChild(img);
  card.appendChild(box);
  card.appendChild(name);
  card.appendChild(info);
  return card;
}

function renderThumbnails() {
  thumbGrid.replaceChildren();
  const color = getBorderColor();
  for (const file of selectedFiles) {
    thumbGrid.appendChild(makeThumbCard(file, color));
  }
}

function updateSelection(files) {
  selectedFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
  revokeObjectUrls();

  exportButton.disabled = selectedFiles.length === 0;
  thumbGrid.hidden = selectedFiles.length === 0;
  emptyState.hidden = selectedFiles.length !== 0;

  renderThumbnails();

  if (selectedFiles.length === 0) {
    setStatus("画像を選択してください。");
    return;
  }

  const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0);
  setStatus(`${selectedFiles.length}枚選択 / 元画像合計 ${formatBytes(totalBytes)}`);
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function uint16(value) {
  return [value & 255, (value >>> 8) & 255];
}

function uint32(value) {
  return [
    value & 255,
    (value >>> 8) & 255,
    (value >>> 16) & 255,
    (value >>> 24) & 255
  ];
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

async function makeZip(entries) {
  const chunks = [];
  const centralDirectory = [];
  let offset = 0;
  const now = dosDateTime(new Date());

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = new Uint8Array(await entry.blob.arrayBuffer());
    const crc = crc32(data);

    const localHeader = new Uint8Array([
      ...uint32(0x04034b50),
      ...uint16(20),
      ...uint16(0),
      ...uint16(0),
      ...uint16(now.dosTime),
      ...uint16(now.dosDate),
      ...uint32(crc),
      ...uint32(data.length),
      ...uint32(data.length),
      ...uint16(nameBytes.length),
      ...uint16(0),
      ...nameBytes
    ]);

    chunks.push(localHeader, data);
    centralDirectory.push({ nameBytes, crc, size: data.length, offset });
    offset += localHeader.length + data.length;
  }

  const centralStart = offset;
  for (const entry of centralDirectory) {
    const header = new Uint8Array([
      ...uint32(0x02014b50),
      ...uint16(20),
      ...uint16(20),
      ...uint16(0),
      ...uint16(0),
      ...uint16(now.dosTime),
      ...uint16(now.dosDate),
      ...uint32(entry.crc),
      ...uint32(entry.size),
      ...uint32(entry.size),
      ...uint16(entry.nameBytes.length),
      ...uint16(0),
      ...uint16(0),
      ...uint16(0),
      ...uint16(0),
      ...uint32(0),
      ...uint32(entry.offset),
      ...entry.nameBytes
    ]);
    chunks.push(header);
    offset += header.length;
  }

  const centralSize = offset - centralStart;
  const endRecord = new Uint8Array([
    ...uint32(0x06054b50),
    ...uint16(0),
    ...uint16(0),
    ...uint16(centralDirectory.length),
    ...uint16(centralDirectory.length),
    ...uint32(centralSize),
    ...uint32(centralStart),
    ...uint16(0)
  ]);
  chunks.push(endRecord);

  return new Blob(chunks, { type: "application/zip" });
}

async function exportImages() {
  if (selectedFiles.length === 0) return;

  exportButton.disabled = true;
  selectButton.disabled = true;
  setStatus("書き出し中...");

  try {
    const color = getBorderColor();
    const quality = Number(qualityInput.value);
    const entries = [];
    const usedNames = new Set();

    for (let index = 0; index < selectedFiles.length; index += 1) {
      const file = selectedFiles[index];
      setStatus(`書き出し中... ${index + 1} / ${selectedFiles.length}`);
      const blob = await squareImageToJpeg(file, color, quality);
      let filename = `${safeBaseName(file.name)}_square.jpg`;
      let suffix = 1;
      while (usedNames.has(filename)) {
        filename = `${safeBaseName(file.name)}_square_${suffix}.jpg`;
        suffix += 1;
      }
      usedNames.add(filename);
      entries.push({ name: filename, blob });
    }

    if (entries.length === 1) {
      downloadBlob(entries[0].blob, entries[0].name);
      setStatus(`保存しました: ${entries[0].name}`);
    } else {
      const zipBlob = await makeZip(entries);
      downloadBlob(zipBlob, "square_images.zip");
      setStatus(`保存しました: square_images.zip / ${entries.length}枚`);
    }
  } catch (error) {
    setStatus(`エラー: ${error.message}`);
  } finally {
    exportButton.disabled = selectedFiles.length === 0;
    selectButton.disabled = false;
  }
}

selectButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => updateSelection(fileInput.files));
exportButton.addEventListener("click", exportImages);
document.querySelectorAll("input[name='borderColor']").forEach((radio) => {
  radio.addEventListener("change", renderThumbnails);
});
qualityInput.addEventListener("input", () => {
  qualityValue.value = qualityInput.value;
  qualityValue.textContent = qualityInput.value;
});
