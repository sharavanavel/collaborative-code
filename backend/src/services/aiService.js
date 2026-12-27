const env = require('../config/env');

function getAiProvider() {
  return env.openaiApiKey ? 'llm' : 'local-analyzer';
}

function extractErrorLine(errorText, language) {
  if (!errorText) return null;
  const patterns = [
    /line\s+(\d+)/i,                     // Python, general
    /main\.js:(\d+)/i,                   // Node.js
    /Main\.java:(\d+)/i,                 // Java
    /main\.(?:c|cpp):(\d+)/i,            // GCC / G++
    /:(\d+):\d+:/,                       // compiler line:col
  ];
  for (const regex of patterns) {
    const match = errorText.match(regex);
    if (match) {
      const line = parseInt(match[1], 10);
      if (Number.isFinite(line) && line > 0) return line;
    }
  }
  return null;
}

function parseJsonResponse(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

/**
 * Call OpenAI-compatible Chat Completions endpoint
 */
async function callLLM(messages, jsonMode = false) {
  const url = `${env.openaiBaseUrl}/chat/completions`;
  const body = {
    model: env.openaiModel,
    messages,
    temperature: 0.2,
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Smart built-in beginner-friendly fallback analyzer when OPENAI_API_KEY is not configured.
 * Ensures localhost demos work completely out of the box.
 */
function localAnalyzeError({ code, error, language }) {
  const lines = (code || '').split('\n');
  const errLower = (error || '').toLowerCase();
  const errorLine = extractErrorLine(error, language);
  const failingLineText = errorLine && lines[errorLine - 1] ? lines[errorLine - 1].trim() : '';

  // 0. Server runtime/compiler missing (not a bug in the user's code!)
  if (errLower.includes('enoent') || errLower.includes('not installed on this server') || errLower.includes('not installed on server')) {
    return {
      provider: 'local-analyzer',
      summary: `${language.toUpperCase()} runtime is missing on the server — your code has no error.`,
      explanation:
        `The server tried to run your ${language} code, but the ${language} runtime/compiler is not installed in this hosting environment.`,
      possibleCause:
        'You are running in Docker/Render without Python/C/C++/Java installed and without a Judge0 API URL configured.',
      errorLine: null,
      debuggingSteps: [
        'Nothing is wrong with your code — do not change it.',
        'Fix Option A (Recommended): Add `JUDGE0_API_URL` and `JUDGE0_API_KEY` in your Render Environment Variables and set `EXECUTION_MODE=judge0`.',
        'Fix Option B: Push the updated `Dockerfile` (which installs Python 3, GCC, G++, and OpenJDK 17) and redeploy on Render.',
      ],
      suggestedCode: null,
    };
  }

  // 1. Python ZeroDivisionError
  if (errLower.includes('zerodivisionerror') || errLower.includes('division by zero')) {
    const suggestedLines = [...lines];
    if (errorLine && lines[errorLine - 1]) {
      const target = lines[errorLine - 1];
      const indent = target.match(/^\s*/)?.[0] || '';
      const divMatch = target.match(/(.+?)\s*\/\s*([a-zA-Z_][\w]*|\d+)/);
      if (divMatch) {
        const divisor = divMatch[2];
        suggestedLines[errorLine - 1] =
          `${indent}if ${divisor} != 0:\n${indent}    ${target.trim()}\n${indent}else:\n${indent}    print("Cannot divide by zero")`;
      }
    }
    return {
      provider: 'local-analyzer',
      summary: 'Division by zero is not allowed.',
      explanation:
        'Your program attempted to divide a number by 0. In mathematics and programming, dividing by zero is undefined, so the runtime stops execution immediately.',
      possibleCause: failingLineText
        ? `On line ${errorLine}, the denominator in \`${failingLineText}\` evaluated to 0.`
        : 'A variable or literal used as the divisor has a value of 0.',
      errorLine,
      debuggingSteps: [
        errorLine ? `Inspect line ${errorLine}: \`${failingLineText}\`.` : 'Locate the division (`/`, `//`, or `%`) operation.',
        'Check the value of the denominator right before dividing (print it or trace where it is assigned).',
        'Add a conditional guard (`if denominator != 0:`) before performing the division.',
        'Decide what should happen when the denominator is 0 (show a friendly message or return a default value).',
      ],
      suggestedCode: suggestedLines.join('\n'),
    };
  }

  // 2. Python SyntaxError / IndentationError
  if (errLower.includes('indentationerror')) {
    return {
      provider: 'local-analyzer',
      summary: 'Incorrect indentation in Python code.',
      explanation:
        'Python uses indentation (leading spaces) instead of braces to group code blocks. A line is indented inconsistently or missing expected indentation.',
      possibleCause: failingLineText
        ? `Line ${errorLine} (\`${failingLineText}\`) does not match the expected indentation level.`
        : 'Mixing tabs and spaces or forgetting to indent after `:`.',
      errorLine,
      debuggingSteps: [
        `Go to line ${errorLine || 'indicated in the error'}.`,
        'Ensure every line inside an `if`, `for`, `while`, `def`, or `class` block is indented by 4 spaces.',
        'Avoid mixing tabs and spaces in the same file.',
      ],
      suggestedCode: code,
    };
  }

  if (errLower.includes('syntaxerror') || errLower.includes('unexpected token')) {
    return {
      provider: 'local-analyzer',
      summary: 'Syntax error — the code could not be parsed.',
      explanation:
        `The ${language} parser encountered unexpected characters or missing punctuation and could not understand the structure of your code.`,
      possibleCause: failingLineText
        ? `Look closely at line ${errorLine} (\`${failingLineText}\`) or the line just above it for a missing bracket, parenthesis, quote, colon, or semicolon.`
        : 'Often caused by an unclosed parenthesis, bracket, quote, missing colon, or typo in a keyword.',
      errorLine,
      debuggingSteps: [
        `Inspect line ${errorLine || 'reported by the compiler'} AND the line immediately before it.`,
        'Verify that all `()`, `{}`, `[]`, and quotes (`"` / `\'`) are properly opened and closed.',
        language === 'python'
          ? 'Check that `if`, `else`, `for`, `while`, and `def` statements end with a colon `:`.'
          : 'Check for missing semicolons `;` or misplaced braces `{}`.',
      ],
      suggestedCode: code,
    };
  }

  // 3. NameError / ReferenceError
  if (errLower.includes('nameerror') || errLower.includes('referenceerror')) {
    const varMatch = error.match(/name '([^']+)' is not defined|(\w+) is not defined/i);
    const missing = varMatch ? varMatch[1] || varMatch[2] : 'a variable';
    return {
      provider: 'local-analyzer',
      summary: `\`${missing}\` is used before it is defined.`,
      explanation:
        `Your program tried to read or call \`${missing}\`, but ${language} could not find any variable, function, or import with that name in scope.`,
      possibleCause: `Typo in the name \`${missing}\`, missing assignment/declaration above line ${errorLine || 'the error'}, or a missing import.`,
      errorLine,
      debuggingSteps: [
        `Check the spelling and capitalization of \`${missing}\` (names are case-sensitive).`,
        `Make sure \`${missing}\` is declared or assigned before line ${errorLine || 'where it is used'}.`,
        'If it comes from a module or library, ensure the import statement is present at the top of the file.',
      ],
      suggestedCode: code,
    };
  }

  // 4. TypeError
  if (errLower.includes('typeerror')) {
    return {
      provider: 'local-analyzer',
      summary: 'Incompatible data type used in an operation.',
      explanation:
        'An operation or function received a value of the wrong type (for example, adding a string and a number, or calling something that is not a function).',
      possibleCause: failingLineText
        ? `One of the operands or arguments in \`${failingLineText}\` has an unexpected type.`
        : 'Mixing strings, numbers, `None`/`null`/`undefined`, or calling a non-callable value.',
      errorLine,
      debuggingSteps: [
        `Inspect line ${errorLine || 'indicated in the traceback'}.`,
        'Print the types of the variables involved (`type(x)` in Python, `typeof x` in JS).',
        'Convert values explicitly if needed (e.g., `int()`, `str()`, `Number()`, `String()`).',
      ],
      suggestedCode: code,
    };
  }

  // 5. IndexError / ArrayIndexOutOfBounds
  if (errLower.includes('indexerror') || errLower.includes('arrayindexoutofboundsexception')) {
    return {
      provider: 'local-analyzer',
      summary: 'Tried to access a list/array index that does not exist.',
      explanation:
        'You requested an element at a position outside the valid bounds of the list or array. Remember that indexing starts at 0 and ends at `length - 1`.',
      possibleCause: 'Off-by-one loop condition (e.g., using `<=` instead of `<`) or indexing an empty collection.',
      errorLine,
      debuggingSteps: [
        `Check the index value used on line ${errorLine || 'indicated in the traceback'}.`,
        'Print the length of the list/array right before accessing it.',
        'Ensure your index satisfies `0 <= index < length`.',
      ],
      suggestedCode: code,
    };
  }

  // 6. NullPointerException
  if (errLower.includes('nullpointerexception')) {
    return {
      provider: 'local-analyzer',
      summary: 'Tried to use an object reference that is null.',
      explanation:
        'A variable holds `null` (points to nothing), and your program attempted to call a method or access a field on it.',
      possibleCause: `An object was not initialized before line ${errorLine || 'the error'}.`,
      errorLine,
      debuggingSteps: [
        `Inspect line ${errorLine || 'indicated in the stack trace'}.`,
        'Check which object reference on that line could be `null`.',
        'Initialize it or add an `if (obj != null)` check before using it.',
      ],
      suggestedCode: code,
    };
  }

  // 7. Time Limit Exceeded
  if (errLower.includes('time limit exceeded')) {
    return {
      provider: 'local-analyzer',
      summary: 'Program took too long and was stopped.',
      explanation:
        'Execution exceeded the allowed time limit. This usually happens because of an infinite loop or a very slow nested loop.',
      possibleCause: 'A `while` loop whose exit condition never becomes false, or waiting for missing standard input.',
      errorLine: null,
      debuggingSteps: [
        'Check every `while` and `for` loop to ensure the loop variable moves toward the exit condition.',
        'If your code reads from stdin, supply test input in the Input tab.',
        'Look for unnecessary repeated work inside loops.',
      ],
      suggestedCode: code,
    };
  }

  // Generic fallback
  return {
    provider: 'local-analyzer',
    summary: error.split('\n').filter(Boolean)[0]?.slice(0, 120) || 'An error occurred during execution.',
    explanation: `The ${language} runtime/compiler reported an error:\n\n${error.trim().slice(0, 500)}\n\n(Add an \`OPENAI_API_KEY\` in \`backend/.env\` to enable full LLM-powered debugging analysis and custom code fixes.)`,
    possibleCause: failingLineText
      ? `The issue likely originates at line ${errorLine}: \`${failingLineText}\`.`
      : 'Check the first error line in the traceback above for the root cause.',
    errorLine,
    debuggingSteps: [
      errorLine ? `Focus on line ${errorLine} first.` : 'Read the error message from top to bottom and find the line inside your file.',
      'Check variable values, types, and boundary conditions right before the failing line.',
      'Re-run the code after making one small fix at a time.',
    ],
    suggestedCode: code,
  };
}

async function explainError({ code, error, language }) {
  if (!error || !error.trim()) {
    throw new Error('Error message is required for AI explanation.');
  }

  if (env.openaiApiKey) {
    const systemPrompt = `You are a friendly, expert programming tutor inside a collaborative code editor.
Analyze the user's source code, programming language, and error/traceback.
Respond ONLY with valid JSON containing these exact keys:
{
  "summary": "One short plain-English sentence summarizing the error",
  "explanation": "Beginner-friendly explanation in simple language (2-4 sentences)",
  "possibleCause": "Specific root cause tied to the user's code",
  "errorLine": 3,
  "debuggingSteps": ["Step 1", "Step 2", "Step 3"],
  "suggestedCode": "Full corrected source code preserving original intent"
}
Rules:
- errorLine must be a 1-indexed integer matching the failing line, or null if unknown.
- suggestedCode must be complete runnable code with minimal targeted fixes.`;

    const userPrompt = `Language: ${language}\n\nSource Code:\n\`\`\`${language}\n${code}\n\`\`\`\n\nError / Traceback:\n\`\`\`\n${error}\n\`\`\``;

    const raw = await callLLM(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      true
    );

    const parsed = parseJsonResponse(raw);
    if (parsed && parsed.explanation) {
      return {
        provider: 'llm',
        model: env.openaiModel,
        summary: parsed.summary || 'Error analysis complete.',
        explanation: parsed.explanation,
        possibleCause: parsed.possibleCause || '',
        errorLine:
          typeof parsed.errorLine === 'number' && parsed.errorLine > 0
            ? parsed.errorLine
            : extractErrorLine(error, language),
        debuggingSteps: Array.isArray(parsed.debuggingSteps) ? parsed.debuggingSteps : [],
        suggestedCode: typeof parsed.suggestedCode === 'string' ? parsed.suggestedCode : code,
      };
    }
  }

  return localAnalyzeError({ code, error, language });
}

async function askFollowUp({ code, error, language, question, history = [] }) {
  if (!question || !question.trim()) {
    throw new Error('Question is required.');
  }

  if (env.openaiApiKey) {
    const messages = [
      {
        role: 'system',
        content: `You are a helpful debugging assistant inside CollaborativeCode. Keep answers clear, concise, and beginner-friendly.
Context language: ${language}
Current code:\n\`\`\`${language}\n${code}\n\`\`\`
Current error:\n\`\`\`\n${error}\n\`\`\``,
      },
      ...history.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || '').slice(0, 1500),
      })),
      { role: 'user', content: question },
    ];
    const answer = await callLLM(messages, false);
    return { provider: 'llm', model: env.openaiModel, answer };
  }

  // Helpful local fallback for follow-up questions
  const qLower = question.toLowerCase();
  const errorLine = extractErrorLine(error, language);
  let answer = '';
  if (qLower.includes('why') || qLower.includes('cause')) {
    answer = `The error happens because ${
      errorLine ? `line ${errorLine}` : 'your code'
    } triggered: \`${error.split('\n').filter(Boolean)[0] || error}\`. Check the values of the variables involved right before that line executes.`;
  } else if (qLower.includes('fix') || qLower.includes('how') || qLower.includes('solve')) {
    answer = `Use the **Accept Suggested Fix** button above if a safe fix was generated, or guard the failing expression${
      errorLine ? ` on line ${errorLine}` : ''
    } and re-run the program to verify.`;
  } else {
    answer = `Good question! Looking at your ${language} error (\`${error
      .split('\n')
      .filter(Boolean)[0]
      ?.slice(0, 100)}\`), focus on the failing line${
      errorLine ? ` (line ${errorLine})` : ''
    }. For full conversational AI follow-ups, add \`OPENAI_API_KEY\` in \`backend/.env\`.`;
  }
  return { provider: 'local-analyzer', answer };
}

module.exports = { explainError, askFollowUp, getAiProvider, extractErrorLine };
