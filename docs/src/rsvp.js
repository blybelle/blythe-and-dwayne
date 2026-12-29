
const API_BASE = "https://wedding-rsvp-api.blyshobel.workers.dev";

const surnameInput = document.getElementById("surname");
const suggestions = document.getElementById("name-suggestions");
const searchMessage = document.getElementById("search-message");

const codeInput = document.getElementById("invitation-code");
const codeError = document.getElementById("code-error");

const verifyButton = document.getElementById("verify-code");
const submitButton = document.getElementById("submit-rsvp");

const rsvpDetails = document.getElementById("rsvp-details");
const guestList = document.getElementById("guest-list");


let selectedLastName = null;
let debounceTimer;
let searchController;
let searchVersion = 0;
let verifying = false;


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
                "We couldn't find an invitation matching those details. Please check the entered details and try again.";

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
                placeholder="First name">

            <input type="text"
                class="last-name"
                placeholder="Last name">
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
            Dietaries
            <input type="text"
                class="dietary"
                placeholder="Any dietary requirements?">
        </label>

    <div class="allergen-section">
        <label>Allergens</label>

        <div class="allergen-select">

            <div class="allergen-input" tabindex="0"
                role="button"
                aria-label="Select allergens"
                aria-expanded="false">

                <div class="selected-allergens"></div>

                <span class="allergen-placeholder">
                    Select allergens...
                </span>

            </div>

            <div class="allergen-options" hidden></div>

        </div>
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


    let selectedAllergens = [];

    try {
        selectedAllergens = guest.allergen ? JSON.parse(guest.allergen) : [];

        if (!Array.isArray(selectedAllergens)) {
            selectedAllergens = [];
        }
    } catch (error) {
        console.error("Invalid allergen data:", error);
        selectedAllergens = [];
    }

    createAllergenOptions(guestCard.querySelector(".allergen-options"), selectedAllergens);

    return guestCard;
}


function createAllergenOptions(container, existingAllergens = []) {

    const selector = container.closest(".allergen-select");

    const input = selector.querySelector(".allergen-input");
    const selectedContainer = selector.querySelector(".selected-allergens");
    const placeholder = selector.querySelector(".allergen-placeholder");

    const selected = new Set(existingAllergens);

    function render() {

        selectedContainer.replaceChildren();
        container.replaceChildren();

        selected.forEach(allergen => {

            const tag = document.createElement("span");
            tag.className = "allergen-tag";

            const text = document.createElement("span");
            text.textContent = allergen;

            const remove = document.createElement("button");
            remove.type = "button";
            remove.textContent = "x";
            remove.setAttribute("aria-label", `Remove ${allergen}`);

            remove.addEventListener("click", event => {

                event.stopPropagation();

                selected.delete(allergen);
                render();

            });

            tag.append(text, remove);
            selectedContainer.appendChild(tag);

        });

        placeholder.hidden = selected.size > 0;

        allergens.forEach(allergen => {

            if (selected.has(allergen)) return;

            const option = document.createElement("button");
            option.type = "button";
            option.textContent = allergen;

            option.addEventListener("click", () => {

                selected.add(allergen);
                render();

            });

            container.appendChild(option);

        });

    }

    function toggleDropdown() {

        container.hidden = !container.hidden;

        input.setAttribute(
            "aria-expanded",
            String(!container.hidden)
        );

    }

    input.addEventListener("click", toggleDropdown);

    input.addEventListener("keydown", event => {

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggleDropdown();
        }

    });

    document.addEventListener("click", event => {

        if (!selector.contains(event.target)) {

            container.hidden = true;
            input.setAttribute("aria-expanded", "false");

        }

    });

    render();

}


function collectRSVP() {
    const responses = [];
    
    document.querySelectorAll(".guest-card").forEach(card => {
        const response = {
            guest_id: Number(card.dataset.guestId),

            first_name: card.querySelector(".first-name").value.trim(),

            last_name: card.querySelector(".last-name").value.trim(),

            roce: card.querySelector('[data-event="roce"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            nuptial: card.querySelector('[data-event="nuptial"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            reception: card.querySelector('[data-event="reception"]')
                .getAttribute("aria-pressed") === "true" ? "yes" : "no",

            dietary: card.querySelector(".dietary").value.trim(),

            allergens: Array.from(
                card.querySelectorAll(".allergen-tag > span")
            ).map(tag => tag.textContent)
        };

        responses.push(response);
    });

    return responses;
}


async function submitRSVP(event) {

    event.preventDefault();

    const message = document.getElementById("rsvp-message");

    const responses = collectRSVP();

    console.debug("collectRSVP:", responses);

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    message.textContent = "";

    try {
        const response = await fetch(
            `${API_BASE}/api/rsvp`,
            {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({updates: responses})
            }
        );

        const data = await response.json();
        console.debug("HTTP Status:", response.status);
        console.debug("API Response:", data);
        
        // if (!response.ok) {
        //     throw new Error(data.error || "Unable to submit RSVP");
        // }
        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}: ${data.error || "Unable to submit RSVP"}`
            );
        }

        message.textContent = "Thank you! Your RSVP has been submitted successfully.";

    } catch (error) {
        console.error("RSVP submission error:", error);
        message.textContent = "Something went wrong. Please try again.";

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Submit RSVP";
    }

}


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

document.getElementById("rsvp-form").addEventListener("submit", submitRSVP);
