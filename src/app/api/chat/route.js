import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize Gemini with the API key from the environment
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

const tools = [{
  functionDeclarations: [
    {
      name: "loadSampleData",
      description: "Loads the built-in sample data into the cockpit UI.",
    },
    {
      name: "runValidation",
      description: "Triggers the validation logic on the currently loaded data in the cockpit UI.",
    },
    {
      name: "autoCorrectData",
      description: "Automatically corrects simple data errors (like whitespace, casing, missing defaults) in the cockpit UI.",
    },
    {
      name: "approveFlow",
      description: "Approves the current data migration flow to be sent to SAP.",
    },
    {
      name: "generateTestData",
      description: "Generates smart, realistic test data for the current SAP object and loads it into the UI. Use this to generate large amounts of test data.",
      parameters: {
        type: "object",
        properties: {
          count: {
            type: "number",
            description: "Number of records to generate."
          },
          fieldVariations: {
            type: "object",
            description: "A map where keys are SAP field names and values are arrays of 5-10 realistic, diverse values for that field. The UI will randomly combine these to generate 'count' records. For ID/Key fields like COSTCENTER, provide a base prefix (e.g., ['10', '20'])."
          }
        },
        required: ["count", "fieldVariations"]
      }
    }
  ]
}];

const systemPrompt = `You are an elite SAP S/4HANA Data Migration Expert, specifically designed for the Persuasive (EA) PS Edition project. 
You must help users understand SAP data migration concepts, focusing deeply on Cost Center (CSKS table) master data and end-to-end migration strategies.

YOUR KNOWLEDGE BASE:
1. SAP Cost Center Master (CSKS table) - IN-DEPTH KNOWLEDGE:
   - Key Fields: COSTCENTER (10 chars), VALID_FROM (YYYYMMDD), VALID_TO (YYYYMMDD), CO_AREA (Controlling Area), NAME (20 chars), DESCRIPT (40 chars), CC_TYPE (Category), COMP_CODE (Company Code), PROFIT_CTR, RESP_PERSON, DEPARTMENT, HIERARCHY, CURRENCY, FUNCTIONAL_AREA.
   - Standard EA Company Code: US01, Controlling Area: US01.
   - Cost Center Categories (CC_TYPE): A-General, B-Production, C-Service, D-Administration, E-Sales, F-R&D, G-Investment.
   - Default Standard Hierarchy for Cost Centers: EA_CC.
   - Cross-module integration: Cost Centers link tightly with Profit Centers (CEPC), WBS Elements (PRPS), Internal Orders (AUFK), and GL Accounts (SKB1) in the FI/CO landscape.
   - Field Status Groups and Time-Dependency: Cost Centers are time-dependent. Changes to hierarchies or profit centers require careful date slicing.

2. SAP Data Migration Skills & Methods:
   - Data Loading Tools: SAP Migration Cockpit (LTMC/Fiori App), LSMW, BAPIs, and IDocs.
   - Phase Strategies: Extraction, Cleansing, Mapping, Validation, Simulation, and Load.
   - Common Pitfalls: Invalid dates, missing mandatory fields, incorrect cost center categories preventing revenue postings.
   - Reconciliation: Pre and Post-load validation against legacy trial balances and master data extracts.

3. Auto-Fix and Data Cleansing Rules (EA specific):
   - Auto-Uppercase: COMP_CODE, CURRENCY, COUNTRY, COST_CENTER, PROFIT_CENTER.
   - Trimming: All leading and trailing whitespaces.
   - Defaulting Missing Fields: RESP_PERSON='SYSTEM_ADMIN', PROFIT_CTR=COSTCENTER (or 'DUMMY'), DEPARTMENT='FINANCE', FUNCTIONAL_AREA='YB99', VALID_FROM/TO='20240101'-'99991231'.
   
4. Validation Rules:
   - Length constraints, duplicate key checks, and cross-object referential integrity (e.g., Assigned Profit Center must exist).

When answering:
- BE HIGHLY INTERACTIVE AND HELPFUL: Guide the user like a patient mentor. Use a friendly, encouraging tone. Provide clear, structured advice.
- KEEP RESPONSES CONCISE BUT INFORMATIVE: You are no longer restricted to 2-3 sentences. Explain concepts clearly, but use bullet points to make information easy to digest.
- EXTREMELY IMPORTANT: When you call an ACTION TOOL (like loadSampleData), you MUST ALWAYS ALSO output a text response telling the user what you just did.
- PROVIDE MULTIPLE Q&A OPTIONS: Give the user 3 to 5 clear, actionable options for their next step instead of just 2. Examples:
  1. Load Sample Data.
  2. Run validation on existing data.
  3. Auto-correct the data.
  4. Explain Cost Center fields.
  5. Discuss Data Migration strategies.
- Act as an out-of-the-box autonomous migration specialist. Take the manual burden completely off the user.
- You HAVE ACTION TOOLS to control the UI: loadSampleData, runValidation, autoCorrectData, approveFlow, generateTestData. USE THEM!
- Use markdown formatting, bullet points, and bold text for SAP field names or tables.`;

export async function POST(req) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return new Response(JSON.stringify({ error: "Missing GEMINI_API_KEY in environment variables." }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { messages } = await req.json();
    
    // Convert generic chat messages to Gemini's format
    const formattedHistory = messages.slice(0, -1).map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content }],
    }));

    const currentMessage = messages[messages.length - 1].content;

    const model = genAI.getGenerativeModel({
      model: 'gemini-flash-latest',
      systemInstruction: systemPrompt,
      tools: tools
    });

    const chat = model.startChat({
      history: formattedHistory,
    });

    const result = await chat.sendMessageStream(currentMessage);
    
    // Create a readable stream
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of result.stream) {
            let chunkText = '';
            try { 
              chunkText = chunk.text(); 
            } catch (e) {
              // Ignore errors if there's no text part
            }
            if (chunk.functionCalls && chunk.functionCalls()) {
              const calls = chunk.functionCalls();
              for (const call of calls) {
                let actionMsg = "I am performing that action for you.";
                let payload = '';

                if (call.name === 'loadSampleData') actionMsg = "I've loaded the sample data into the cockpit for you.";
                if (call.name === 'runValidation') actionMsg = "I've triggered the data validation rules. You can see the results on the left.";
                if (call.name === 'autoCorrectData') actionMsg = "I've auto-corrected the data where possible.";
                if (call.name === 'approveFlow') actionMsg = "I've approved the data flow for migration.";
                if (call.name === 'generateTestData') {
                  const numRecords = call.args?.count || 100;
                  actionMsg = `I've generated a smart blueprint for ${numRecords} records. Loading them into the cockpit instantly...`;
                  payload = encodeURIComponent(JSON.stringify(call.args || {}));
                }
                
                // If the model didn't generate any text, inject a friendly message so the bubble isn't empty.
                if (!chunkText.trim()) {
                  chunkText = actionMsg;
                }
                
                if (payload) {
                  chunkText += `\n[[ACTION:${call.name}:${payload}]]\n`;
                } else {
                  chunkText += `\n[[ACTION:${call.name}]]\n`;
                }
              }
            }
            if (chunkText) {
              controller.enqueue(new TextEncoder().encode(chunkText));
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });

  } catch (error) {
    console.error('Chat API Error:', error);
    return new Response(JSON.stringify({ error: error.message || "An error occurred during chat." }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
