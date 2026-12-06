const container = document.querySelector(".image-container");
const loadBtn = document.getElementById("loadMore");

function addNewImages(count) {
  for (let i = 0; i < count; i++) {
    const img = document.createElement("img");
    img.src = `https://picsum.photos/300?random=${Math.floor(Math.random() * 2000)}`;
    img.alt = "Random photo";
    img.loading = "lazy";
    container.appendChild(img);
  }
}

loadBtn.addEventListener("click", () => addNewImages(10));
