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

async function bodyOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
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

const jsonIn = (block, open) => JSON.parse(block.text.slice(block.text.indexOf(open)));

/** A rewrite with a number the profile lacks, and one bullet left out. */
function tailoringOf([profileBlock, listBlock]) {
  const [job] = jsonIn(profileBlock, "{").experience;
  const [first] = job.bullets;
  const listed = listBlock.text.startsWith("The requirements:")
    ? jsonIn(listBlock, "[")
    : [];
  const requirementIds = listed.slice(0, 1).map(({ id }) => id);
  const none = { ids: [], reason: "", requirementIds: [] };
  return {
    rewrites: [
      {
        targetId: first.id,
        text: "Coordinated weekly releases for 40 people.",
        sourceIds: [first.id],
        reason: "The post asks for coordination.",
        requirementIds,
      },
    ],
    bulletOrders: [
      { entryId: job.id, ids: [first.id], reason: "Keeps what the post asks for.", requirementIds },
    ],
    skillOrder: none,
    projectOrder: none,
    shownIds: [],
  };
}

const unchanged = { ids: [], reason: "", requirementIds: [] };
const NO_CHANGES = {
  rewrites: [],
  bulletOrders: [],
  skillOrder: unchanged,
  projectOrder: unchanged,
  shownIds: [],
};

/** The writing call is streamed, so its reply is sent as events. */
function sendStream(response, value) {
  const text = JSON.stringify(value);
  const events = [
    { type: "message_start", message: { ...MESSAGE, model: "claude-opus-5-5", content: [], stop_reason: null } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 200 } },
    { type: "message_stop" },
  ];
  response.writeHead(200, { "Content-Type": "text/event-stream" });
  for (const event of events) {
    response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  }
  response.end();
}

/** Passes every rewrite, so that only the code check flags anything. */
const checksOf = ([, rewrites]) => ({
  checks: jsonIn(rewrites, "[").map(({ targetId }) => ({ targetId, supported: true, problem: "" })),
});

createServer(async (request, response) => {
  if (request.method !== "POST") return send(response, 200, { ready: true });
  const { messages, stream } = await bodyOf(request);
  const content = messages[0].content;
  if (content[1]?.text?.startsWith("The rewrites:")) {
    return send(response, 200, reply(checksOf(content)));
  }
  const isImport = content[0].type === "document";
  // What picks the answer: the uploaded file, or the job post.
  const file = isImport
    ? Buffer.from(content[0].source.data, "base64").toString()
    : content.at(-1).text;
  const counting = request.url.startsWith("/v1/messages/count_tokens");

  if (counting) {
    if (file.includes("DAMAGED")) return send(response, 400, apiError("invalid_request_error"));
    return send(response, 200, { input_tokens: 1000 });
  }
  if (file.includes("OUTAGE")) return send(response, 500, apiError("api_error"));
  if (file.includes("SLOW")) await new Promise((done) => setTimeout(done, SLOW_MS));
  if (stream) {
    const asked = JSON.stringify(content).includes("NOCHANGES");
    return sendStream(response, asked ? NO_CHANGES : tailoringOf(content));
  }
  send(response, 200, reply(isImport ? RESUME : analysisOf(content)));
}).listen(port);
