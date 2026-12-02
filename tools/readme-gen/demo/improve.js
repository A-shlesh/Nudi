// "Improve wording with AI": sends the rules' draft to the Nudi backend, whose AI rewords it. No key in the browser.
"use strict";

// Another backend (for example the cloud one) can be chosen with ?backend=https://... in the page address.
const BACKEND_URL = new URLSearchParams(location.search).get("backend") || "http://127.0.0.1:8787";

/** Asks the Nudi backend to reword the sections with AI (the key stays on the server). */
async function improveWording(project, rules) {
  const body = {
    problem: project.problem.slice(0, 4000),
    categories: project.categories.map((name) => rules.categories[name].label),
    stack: project.stack,
    features: project.features,
    sections: draftSections(project, rules),
    guides: rules.guides,
  };
  let response;
  try {
    response = await fetch(`${BACKEND_URL}/readme/improve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new FriendlyError("The Nudi backend is not running", `Start it (./start.sh or start.ps1) so it answers at ${BACKEND_URL}, then try again.`);
  }
  if (response.status === 503) {
    throw new FriendlyError("No AI model is set up", "Add a Bedrock, Gemini or Groq key to backend/.env and restart the backend.");
  }
  if (!response.ok) throw new FriendlyError("The backend answered with an error", `Status ${response.status}. Try again in a moment.`);
  return response.json();
}
