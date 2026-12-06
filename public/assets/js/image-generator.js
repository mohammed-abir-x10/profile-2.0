const themeToggle = document.querySelector(".theme-toggle");
const genPage = document.querySelector(".gen-page");
const promptForm = document.querySelector(".prompt-form");
const promptInput = document.querySelector(".prompt-input");
const promptBtn = document.querySelector(".prompt-btn");
const generateBtn = document.querySelector(".generate-btn");
const modelSelect = document.getElementById("model-select");
const countSelect = document.getElementById("count-select");
const ratioSelect = document.getElementById("ratio-select");
const gridGallery = document.querySelector(".gallery-grid");

const ENDPOINT = "/api/generate"; // serverless proxy (the API key lives in Vercel env vars)

const examplePrompt = [
  "A magic forest with glowing plants and fairy homes among giant mushrooms",
  "An old steampunk airship floating through golden clouds at sunset",
  "A future Mars colony with glass domes and gardens against red mountains",
  "A dragon sleeping on gold coins in a crystal cave",
  "An underwater kingdom with merpeople and glowing coral buildings",
  "A floating island with waterfalls pouring into clouds below",
  "A witch's cottage in fall with magic herbs in the garden",
  "A robot painting in a sunny studio with art supplies around it",
  "A magical library with floating glowing books and spiral staircases",
  "A Japanese shrine during cherry blossom season with lanterns and misty mountains",
  "A cosmic beach with glowing sand and an aurora in the night sky",
  "A medieval marketplace with colorful tents and street performers",
  "A cyberpunk city with neon signs and flying cars at night",
  "A peaceful bamboo forest with a hidden ancient temple",
  "A giant turtle carrying a village on its back in the ocean",
];

// Set theme from saved preference (default: dark, like the rest of the site)
const applyTheme = (dark) => {
  genPage.classList.toggle("dark-theme", dark);
  themeToggle.querySelector("i").className = dark ? "fa-solid fa-sun" : "fa-solid fa-moon";
};
applyTheme(localStorage.getItem("theme") !== "light");

const toggleTheme = () => {
  const dark = !genPage.classList.contains("dark-theme");
  localStorage.setItem("theme", dark ? "dark" : "light");
  applyTheme(dark);
};

const getImageDimensions = (aspectRatio, baseSize = 512) => {
  const [width, height] = aspectRatio.split("/").map(Number);
  const scale = baseSize / Math.sqrt(width * height);
  // dimensions must be multiples of 16
  return {
    width: Math.floor(Math.round(width * scale) / 16) * 16,
    height: Math.floor(Math.round(height * scale) / 16) * 16,
  };
};

const updateImageCard = (index, imgUrl) => {
  const card = document.getElementById(`img-card-${index}`);
  if (!card) return;
  card.classList.remove("loading");
  card.innerHTML = `<img src="${imgUrl}" class="result-img" alt="Generated image" />
    <div class="image-overlay">
      <a href="${imgUrl}" class="img-download-btn" download="${Date.now()}-${index}.png" aria-label="Download image">
        <i class="fa-solid fa-download"></i>
      </a>
    </div>`;
};

const showCardError = (index, message) => {
  const card = document.getElementById(`img-card-${index}`);
  if (!card) return;
  card.classList.replace("loading", "error");
  card.querySelector(".status-txt").textContent = message;
};

const generateImages = async (model, count, aspectRatio, prompt) => {
  const { width, height } = getImageDimensions(aspectRatio);
  generateBtn.setAttribute("disabled", "true");

  const jobs = Array.from({ length: count }, async (_, i) => {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt, width, height }),
      });
      if (!res.ok) {
        let msg = "Generation failed.";
        try { msg = (await res.json()).error || msg; } catch (_) {}
        throw new Error(msg);
      }
      updateImageCard(i, URL.createObjectURL(await res.blob()));
    } catch (err) {
      console.error(err);
      showCardError(i, err.message);
    }
  });

  await Promise.allSettled(jobs);
  generateBtn.removeAttribute("disabled");
};

// Placeholder cards with loading spinners
const createImageCards = (model, count, aspectRatio, prompt) => {
  gridGallery.innerHTML = "";
  for (let i = 0; i < count; i++) {
    gridGallery.insertAdjacentHTML(
      "beforeend",
      `<div class="img-card loading" id="img-card-${i}" style="aspect-ratio: ${aspectRatio}">
         <div class="status-conatainer">
           <div class="spinner"></div>
           <i class="fa-solid fa-triangle-exclamation"></i>
           <p class="status-txt">Generating...</p>
         </div>
       </div>`
    );
  }
  generateImages(model, count, aspectRatio, prompt);
};

const handleFormSubmit = (e) => {
  e.preventDefault();
  const model = modelSelect.value;
  const count = parseInt(countSelect.value) || 1;
  const aspectRatio = ratioSelect.value || "1/1";
  const prompt = promptInput.value.trim();
  if (!prompt) return;
  createImageCards(model, count, aspectRatio, prompt);
};

promptBtn.addEventListener("click", () => {
  promptInput.value = examplePrompt[Math.floor(Math.random() * examplePrompt.length)];
  promptInput.focus();
});
promptForm.addEventListener("submit", handleFormSubmit);
themeToggle.addEventListener("click", toggleTheme);

// Only logged-in users can generate images
window.me.then((user) => {
  if (!user) location.href = "/login?next=/image-generator";
});
