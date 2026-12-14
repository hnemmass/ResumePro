// A local stand-in for the Claude API, so browser tests reach nothing paid.
// A word inside the uploaded file picks how it answers.
import { createServer } from "node:http";

const port = Number(process.argv[2]);
const SLOW_MS = 5_000;

const RESUME = {
  contact: {
    fullName: "Alex Imported",
    email: "alex@example.test",
    phone: "",
    location: "York",
    links: ["alex.example"],
  },
  summary: "Planner.",
  experience: [
    {
      title: "Project planner",
      company: "Contoso",
      start: "2020-04",
      end: "",
      current: true,
      bullets: ["Planned releases."],
    },
  ],
  education: [],
  skills: ["Scheduling"],
  projects: [],
  certifications: [],
  languages: [],
  notImported: ["Volunteering: food bank"],
};

const MESSAGE = {
  id: "msg_stand_in",
  type: "message",
  role: "assistant",
  model: "claude-haiku-5-5",
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 1000, output_tokens: 200 },
};

const apiError = (type) => ({ type: "error", error: { type, message: "stand-in" } });

function send(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function contentOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString()).messages[0].content;
}

const reply = (value) => ({
  ...MESSAGE,
  content: [{ type: "text", text: JSON.stringify(value) }],
});

/** The profile's first bullet shows the first requirement is met. */
function analysisOf([profileBlock, , postBlock]) {
  const profile = JSON.parse(profileBlock.text.slice(profileBlock.text.indexOf("{")));
  const bullet = profile.experience[0]?.bullets[0]?.id;
  return {
    isJobPost: !postBlock.text.includes("NOTAJOB"),
    title: "Project coordinator",
    company: "Contoso",
    requirements: [
      { text: "Release coordination", importance: "must", status: "met", sourceIds: [bullet] },
      { text: "Budget tracking", importance: "nice", status: "missing", sourceIds: [] },
    ],
  };
}

createServer(async (request, response) => {
  if (request.method !== "POST") return send(response, 200, { ready: true });
  const content = await contentOf(request);
  const isImport = content[0].type === "document";
  // What picks the answer: the uploaded file, or the job post.
  const file = isImport
    ? Buffer.from(content[0].source.data, "base64").toString()
    : content[2].text;
  const counting = request.url.startsWith("/v1/messages/count_tokens");

  if (counting) {
    if (file.includes("DAMAGED")) return send(response, 400, apiError("invalid_request_error"));
    return send(response, 200, { input_tokens: 1000 });
  }
  if (file.includes("OUTAGE")) return send(response, 500, apiError("api_error"));
  if (file.includes("SLOW")) await new Promise((done) => setTimeout(done, SLOW_MS));
  send(response, 200, reply(isImport ? RESUME : analysisOf(content)));
}).listen(port);
