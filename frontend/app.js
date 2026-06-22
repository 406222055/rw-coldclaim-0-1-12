const eventLabels = {
  temperature: "温度超标",
  delay: "配送延误",
  package_damage: "包装破损",
  shortage: "缺货少件",
};

const statusLabels = {
  pending: "待处理",
  approved: "已通过",
  rejected: "已驳回",
  more_info: "补充资料",
};

const MAX_IMAGES = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const VALID_IMAGE_TYPES = ["image/jpeg", "image/png"];

const state = {
  claims: [],
  selectedFiles: [],
};

const claimForm = document.querySelector("#claimForm");
const formMessage = document.querySelector("#formMessage");
const claimList = document.querySelector("#claimList");
const statusFilter = document.querySelector("#statusFilter");
const eventFilter = document.querySelector("#eventFilter");
const template = document.querySelector("#claimTemplate");
const imageInput = document.querySelector("#imageInput");
const addImageBtn = document.querySelector("#addImageBtn");
const imagePreview = document.querySelector("#imagePreview");
const lightbox = document.querySelector("#lightbox");
const lightboxImg = document.querySelector("#lightboxImg");
const lightboxClose = document.querySelector(".lightbox-close");
const lightboxBackdrop = document.querySelector(".lightbox-backdrop");

if (addImageBtn) addImageBtn.addEventListener("click", () => imageInput.click());
if (imageInput) imageInput.addEventListener("change", () => {
  const files = Array.from(imageInput.files);
  imageInput.value = "";

  const totalAfterAdd = state.selectedFiles.length + files.length;
  if (totalAfterAdd > MAX_IMAGES) {
    setMessage(`最多上传 ${MAX_IMAGES} 张图片，当前已有 ${state.selectedFiles.length} 张，本次选择 ${files.length} 张`, "error");
    return;
  }

  const invalidTypeFiles = files.filter((file) => !VALID_IMAGE_TYPES.includes(file.type));
  if (invalidTypeFiles.length > 0) {
    setMessage("仅支持 jpg/png 格式图片", "error");
    return;
  }

  const oversizedFiles = files.filter((file) => file.size > MAX_IMAGE_SIZE);
  if (oversizedFiles.length > 0) {
    setMessage("单张图片不能超过 5MB", "error");
    return;
  }

  state.selectedFiles.push(...files);
  setMessage("", "");
  renderImagePreview();
});

function renderImagePreview() {
  if (!imagePreview || !addImageBtn) return;
  imagePreview.replaceChildren();
  state.selectedFiles.forEach((file, index) => {
    const wrapper = document.createElement("div");
    wrapper.className = "preview-item";

    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = file.name;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "preview-remove";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      state.selectedFiles.splice(index, 1);
      renderImagePreview();
    });

    wrapper.append(img, removeBtn);
    imagePreview.append(wrapper);
  });
  addImageBtn.disabled = state.selectedFiles.length >= MAX_IMAGES;
}

if (claimForm) claimForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (state.selectedFiles.length > MAX_IMAGES) {
    setMessage(`最多上传 ${MAX_IMAGES} 张图片`, "error");
    return;
  }
  for (const file of state.selectedFiles) {
    if (!VALID_IMAGE_TYPES.includes(file.type)) {
      setMessage("仅支持 jpg/png 格式图片", "error");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setMessage("单张图片不能超过 5MB", "error");
      return;
    }
  }

  const form = new FormData(claimForm);
  const payload = new FormData();
  payload.append("shipmentNo", form.get("shipmentNo"));
  payload.append("storeName", form.get("storeName"));
  payload.append("contactName", form.get("contactName"));
  payload.append("eventType", form.get("eventType"));
  payload.append("temperatureCelsius", form.get("temperatureCelsius"));
  payload.append("requestedAmount", form.get("requestedAmount"));
  payload.append("description", form.get("description"));
  state.selectedFiles.forEach((file) => {
    payload.append("images", file);
  });

  setMessage("正在提交...", "");
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      body: payload,
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "提交失败");
    }
    claimForm.reset();
    claimForm.elements.temperatureCelsius.value = "8.5";
    state.selectedFiles = [];
    renderImagePreview();
    setMessage("赔付申请已创建。", "success");
    await loadClaims();
  } catch (error) {
    setMessage(error.message, "error");
  }
});

if (statusFilter) statusFilter.addEventListener("change", loadClaims);
if (eventFilter) eventFilter.addEventListener("change", loadClaims);

if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
if (lightboxBackdrop) lightboxBackdrop.addEventListener("click", closeLightbox);
if (lightbox) document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !lightbox.hidden) {
    closeLightbox();
  }
});

function openLightbox(src) {
  if (!lightbox || !lightboxImg) return;
  lightboxImg.src = src;
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  if (!lightbox || !lightboxImg) return;
  lightbox.hidden = true;
  lightboxImg.src = "";
  document.body.style.overflow = "";
}

async function loadClaims() {
  if (!statusFilter || !eventFilter || !claimList) return;
  const query = new URLSearchParams();
  if (statusFilter.value) query.set("status", statusFilter.value);
  if (eventFilter.value) query.set("eventType", eventFilter.value);

  try {
    const response = await fetch(`/api/claims?${query.toString()}`);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "读取失败");
    }
    state.claims = result;
    renderClaims();
    renderSummary();
  } catch (error) {
    claimList.innerHTML = `<div class="empty">${escapeHTML(error.message)}</div>`;
  }
}

function renderClaims() {
  if (!claimList || !template) return;
  claimList.replaceChildren();
  if (state.claims.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "暂无符合条件的赔付申请";
    claimList.append(empty);
    return;
  }

  state.claims.forEach((claim) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.querySelector("h3").textContent = `${claim.shipmentNo} · ${claim.storeName}`;
    node.querySelector(".meta").textContent = `${eventLabels[claim.eventType]} · ${claim.contactName} · ${formatTime(claim.createdAt)}`;
    node.querySelector(".amount-block strong").textContent = formatMoney(claim.requestedAmount);
    node.querySelector(".description").textContent = claim.description;

    const status = node.querySelector(".status-pill");
    status.textContent = statusLabels[claim.status];
    status.classList.add(`status-${claim.status}`);

    const imagesContainer = node.querySelector(".claim-images");
    if (claim.images && claim.images.length > 0) {
      const label = document.createElement("span");
      label.className = "images-label";
      label.textContent = `证据图片（${claim.images.length}张）`;
      imagesContainer.append(label);

      const thumbRow = document.createElement("div");
      thumbRow.className = "images-thumb-row";
      claim.images.forEach((filename) => {
        const imgSrc = `/api/claims/${encodeURIComponent(claim.id)}/images/${encodeURIComponent(filename)}`;
        const thumb = document.createElement("img");
        thumb.className = "claim-thumb";
        thumb.src = imgSrc;
        thumb.alt = filename;
        thumb.addEventListener("click", () => openLightbox(imgSrc));
        thumbRow.append(thumb);
      });
      imagesContainer.append(thumbRow);
    }

    const details = node.querySelector(".details");
    details.append(
      detailItem("到货温度", `${claim.temperatureCelsius.toFixed(1)} C`),
      detailItem("处理状态", statusLabels[claim.status]),
      detailItem("赔付金额", formatMoney(claim.approvedAmount)),
      detailItem("处理说明", claim.handlerNote || "未处理")
    );

    const resolveForm = node.querySelector(".resolve-form");
    if (claim.status !== "pending") {
      resolveForm.hidden = true;
    } else {
      resolveForm.addEventListener("submit", (event) => resolveClaim(event, claim.id));
      resolveForm.elements.status.addEventListener("change", () => syncApprovedAmount(resolveForm));
      syncApprovedAmount(resolveForm);
    }

    claimList.append(node);
  });
}

async function resolveClaim(event, id) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.elements.status.value;
  const payload = {
    status,
    approvedAmount: status === "approved" ? Number(form.elements.approvedAmount.value) : 0,
    handlerNote: form.elements.handlerNote.value,
  };

  try {
    const response = await fetch(`/api/claims/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "处理失败");
    }
    setMessage("处理结果已保存。", "success");
    await loadClaims();
  } catch (error) {
    setMessage(error.message, "error");
  }
}

function syncApprovedAmount(form) {
  const approved = form.elements.status.value === "approved";
  form.elements.approvedAmount.disabled = !approved;
  form.elements.approvedAmount.required = approved;
  if (!approved) {
    form.elements.approvedAmount.value = "";
  }
}

function renderSummary() {
  const totalCount = document.querySelector("#totalCount");
  const pendingCount = document.querySelector("#pendingCount");
  const approvedAmountEl = document.querySelector("#approvedAmount");
  if (!totalCount || !pendingCount || !approvedAmountEl) return;
  const allClaims = state.claims;
  const pending = allClaims.filter((claim) => claim.status === "pending").length;
  const approvedAmount = allClaims.reduce((sum, claim) => sum + claim.approvedAmount, 0);
  totalCount.textContent = String(allClaims.length);
  pendingCount.textContent = String(pending);
  approvedAmountEl.textContent = formatMoney(approvedAmount);
}

function detailItem(label, value) {
  const item = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = label;
  item.append(title, document.createTextNode(value));
  return item;
}

function formatMoney(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function setMessage(text, type) {
  if (!formMessage) return;
  formMessage.textContent = text;
  formMessage.className = `message ${type || ""}`.trim();
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (char) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return replacements[char];
  });
}

if (claimForm) {
  loadClaims();
}
