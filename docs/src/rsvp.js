
const API_BASE = "https://wedding-rsvp-api.blyshobel.workers.dev";

const surnameInput = document.getElementById("surname");
const suggestions = document.getElementById("name-suggestions");
const searchMessage = document.getElementById("search-message");

const codeInput = document.getElementById("invitation-code");
const codeError = document.getElementById("code-error");

// const selectedNameElement = document.getElementById("selected-name");
const verifyButton = document.getElementById("verify-code");

const rsvpDetails = document.getElementById("rsvp-details");
const guestList = document.getElementById("guest-list");

let selectedLastName = null;
let debounceTimer;
let searchController;
let searchVersion = 0;
let verifying = false;

const allergens = [
    "Celery",
    "Gluten",
    "Crustaceans",
    "Eggs",
    "Fish",
    "Lupin",
    "Milk",
    "Molluscs",
    "Mustard",
    "Nuts",
    "Peanuts",
    "Sesame",
    "Soya",
    "Sulphur dioxide and sulphites"
];


// fetch on load for instant client-side filtering
async function fetchNames(value, version) {
    const controller = new AbortController();
    searchController = controller;

    try {
        const response = await fetch(
            `${API_BASE}/api/fetch-names?char=${encodeURIComponent(value)}`,
            { signal: controller.signal }
        );

        if (!response.ok) {
            throw new Error("Unable to search names");
        }

        const data = await response.json();

        // Ignore results from an outdated search
        if (version !== searchVersion) return;

        displaySuggestions(data.names ?? []);

    } catch (error) {
        if (error.name === "AbortError") return;
        if (version !== searchVersion) return;

        searchMessage.textContent = "We couldn't search right now. Please try again.";

    }

}


function selectName(lastName) {

    // Store the selected surname
    selectedLastName = lastName;

    // Populate the textbox
    surnameInput.value = lastName;

    // Clear suggestions and messages
    suggestions.replaceChildren();
    searchMessage.textContent = "";

    // Cancel pending searches
    clearTimeout(debounceTimer);
    searchController?.abort();
    searchVersion++;

}


// Display matching surnames
function displaySuggestions(names) {
    suggestions.replaceChildren();

    if (names.length === 0) {
        searchMessage.textContent = "No matching surnames found.";
        return;
    }

    names.forEach(person => {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = person.last_name;

        button.addEventListener("click", () => {
            selectName(person.last_name);
        });

        suggestions.appendChild(button);

    });
}



// Auto capitalise while typing
codeInput.addEventListener("input", () => {
    codeInput.value = codeInput.value
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 5);
});



// Search surnames on type
surnameInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);

    searchController?.abort();
    searchVersion++;

    // Reset previous selection
    selectedLastName = null;


    const version = searchVersion;
    const value = surnameInput.value.trim();

    suggestions.replaceChildren();
    searchMessage.textContent = "";

    if (value.length < 3) {
        return;
    }

    debounceTimer = setTimeout(() => {
        fetchNames(value, version);
    }, 500);

});


verifyButton.addEventListener("click", verifyInvitation);


codeInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        verifyInvitation();
    }
});


async function verifyInvitation() {

    if (verifying) return;

    const code = codeInput.value.trim().toUpperCase();

    codeError.textContent = "";

    if (!selectedLastName) {
        codeError.textContent =
            "Please select your surname first.";
        return;
    }
    
    if (!/^[A-Z]{5}$/.test(code)) {
        codeError.textContent =
            "Please enter your 5-letter invitation code.";
        return;
    }

    verifying = true;
    verifyButton.disabled = true;
    verifyButton.textContent = "Checking...";

    try {

        const params = new URLSearchParams({
            lastName: selectedLastName,
            code: code
        });

        const response = await fetch(
            `${API_BASE}/api/rsvp-group-details?${params}`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Unable to verify invitation"
            );
        }

        if (!Array.isArray(data.guests) || data.guests.length === 0) {

            codeError.textContent =
                "We couldn't find an invitation matching those details. Please check your code and try again.";

            return;
        }

        displayGuests(data.guests);

    } catch (error) {

        codeError.textContent =
            "We couldn't verify your invitation right now. Please try again.";

        console.error("Verification error:", error);

    } finally {

        verifying = false;
        verifyButton.disabled = false;
        verifyButton.textContent = "Continue";

    }

}


function displayGuests(guests) {
    guestList.replaceChildren();

    guests.forEach(guest => {
        const guestForm = createGuestForm(guest);
        guestList.appendChild(guestForm);
    });

    document.getElementById("name-search-section").hidden = true;
    document.getElementById("rsvp-details").hidden = false;

    // Expand the layout when RSVP details are displayed
    document.body.classList.add("rsvp-details-active");

}


function createGuestForm(guest) {

    const guestCard = document.createElement("div");
    guestCard.className = "guest-card";
    guestCard.dataset.guestId = guest.guest_id;

    guestCard.innerHTML = `
    <!-- ROW 1: NAME + EVENTS -->
    <div class="guest-main">

        <div class="guest-name">
            <input type="text"
                class="first-name"
                placeholder="First name"
                readonly>

            <input type="text"
                class="last-name"
                placeholder="Last name"
                readonly>
        </div>

        <div class="event-buttons">

            <button type="button"
                    class="event-toggle"
                    data-event="roce"
                    aria-pressed="false">
                Roce
            </button>

            <button type="button"
                    class="event-toggle"
                    data-event="nuptial"
                    aria-pressed="false">
                Nuptial
            </button>

            <button type="button"
                    class="event-toggle"
                    data-event="reception"
                    aria-pressed="false">
                Reception
            </button>

        </div>

    </div>

    <!-- ROW 2: DIETARY + ALLERGENS -->
    <div class="guest-extra">

        <label class="dietary-section">
            Dietary requirements
            <input type="text"
                class="dietary"
                placeholder="Any dietary requirements?">
        </label>

        <div class="allergen-section">
            <label>Allergens</label>

            <details class="allergen-dropdown">
                <summary>Select allergens</summary>

                <div class="allergen-options"></div>
            </details>
        </div>

    </div>
    `;

    guestCard.querySelector(".first-name").value = guest.first_name ?? "";
    guestCard.querySelector(".last-name").value = guest.last_name ?? "";

    guestCard.querySelectorAll(".event-toggle").forEach(button => {
        const event = button.dataset.event;

        // Initialise using the existing RSVP response
        const attending = guest[event] === "yes";
        button.setAttribute("aria-pressed", String(attending));

        button.addEventListener("click", () => {
            const isSelected = button.getAttribute("aria-pressed") === "true";
            button.setAttribute("aria-pressed", String(!isSelected));
        });

    });

    guestCard.querySelector(".dietary").value = guest.dietary ?? "";

    createAllergenOptions(
        guestCard.querySelector(".allergen-options")
    );

    return guestCard;
}


function createAllergenOptions(container) {

    allergens.forEach(allergen => {

        const label = document.createElement("label");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = allergen;

        label.append(checkbox, document.createTextNode(` ${allergen}`));

        container.appendChild(label);

    });

    const summary = container.closest(".allergen-dropdown").querySelector("summary");

    container.addEventListener("change", () => {
        const selected = container.querySelectorAll("input:checked");

        summary.textContent = selected.length ? `${selected.length} allergen(s) selected` : "Select allergens";
    });

}


function collectRSVP() {

    const responses = [];

    document.querySelectorAll(".guest-card").forEach(card => {

        const response = {
            guest_id: Number(card.dataset.guestId),

            roce: card.querySelector('[data-event="roce"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            nuptial: card.querySelector('[data-event="nuptial"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            reception: card.querySelector('[data-event="reception"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            dietary: card.querySelector(".dietary").value.trim(),

            allergens: Array.from(
                card.querySelectorAll(".allergen-options input:checked")
            ).map(input => input.value)
        };

        responses.push(response);

    });

    return responses;
}
