const invitation = document.getElementById("invitation");
const scene = document.querySelector(".invitation-scene");
const instruction = document.getElementById("instruction");
const continueButton = document.getElementById("continueButton");

let isOpened = false;

function openInvitation() {

  if (isOpened) return;

  isOpened = true;

  // Start unfolding
  invitation.classList.add("open");
  scene.classList.add("open");

  invitation.setAttribute("aria-expanded", "true");

  // Hide instruction
  instruction.classList.add("hidden");

  // Reveal website button after unfolding
  setTimeout(() => {

    instruction.hidden = true;

    continueButton.hidden = false;

    requestAnimationFrame(() => {
      continueButton.classList.add("visible");
    });

  }, 2500);

}

// Tap / click
invitation.addEventListener("click", openInvitation);

// Keyboard accessibility
invitation.addEventListener("keydown", (event) => {

  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openInvitation();
  }

});