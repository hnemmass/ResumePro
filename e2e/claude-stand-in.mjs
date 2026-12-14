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
  content: [{ type: "text", text: JSON.stringify(RESUME) }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 1000, output_tokens: 200 },
};

const apiError = (type) => ({ type: "error", error: { type, message: "stand-in" } });

function send(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function fileIn(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const { messages } = JSON.parse(Buffer.concat(chunks).toString());
  return Buffer.from(messages[0].content[0].source.data, "base64").toString();
}

createServer(async (request, response) => {
  if (request.method !== "POST") return send(response, 200, { ready: true });
  const file = await fileIn(request);
  const counting = request.url.startsWith("/v1/messages/count_tokens");

  if (counting) {
    if (file.includes("DAMAGED")) return send(response, 400, apiError("invalid_request_error"));
    return send(response, 200, { input_tokens: 1000 });
  }
  if (file.includes("OUTAGE")) return send(response, 500, apiError("api_error"));
  if (file.includes("SLOW")) await new Promise((done) => setTimeout(done, SLOW_MS));
  send(response, 200, MESSAGE);
}).listen(port);
