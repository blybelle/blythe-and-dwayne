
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
    codeInput.value = "";
    codeError.textContent = "";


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

        displayRSVP(data.guests);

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
