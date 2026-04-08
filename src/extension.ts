import * as vscode from 'vscode';
import { GoogleGenerativeAI } from '@google/generative-ai';

const diagnosticCollection = vscode.languages.createDiagnosticCollection('runguard');
let analysisTimeout: any; 

export function activate(context: vscode.ExtensionContext) {
    // THIS LINE IS WHAT CONNECTS TO THE BUTTON
    let testCommand = vscode.commands.registerCommand('runguard.testAPI', async () => {
        const doc = vscode.window.activeTextEditor?.document;
        if (doc) {
            vscode.window.showInformationMessage('RunGuard: Manually checking this file...');
            analyzeCode(doc);
        } else {
            vscode.window.showErrorMessage('Open a file first to test RunGuard!');
        }
    });

    // This handles the automatic checking while you type
    let autoCheck = vscode.workspace.onDidChangeTextDocument(event => {
        if (analysisTimeout) { clearTimeout(analysisTimeout); }
        analysisTimeout = setTimeout(() => {
            analyzeCode(event.document);
        }, 3000);
    });

    context.subscriptions.push(testCommand, autoCheck, diagnosticCollection);
}

async function analyzeCode(document: vscode.TextDocument) {
    if (document.languageId !== 'javascript' && document.languageId !== 'typescript' && document.languageId !== 'html') { return; }

    const apiKey = "YOUR_API_KEY_HERE"; // <--- PASTE YOUR KEY HERE
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const code = document.getText();
    const prompt = `Act as an expert coding tutor for beginner web development students. 
Analyze the following HTML code for common beginner mistakes, structural errors, and bad practices. 
Return ONLY a valid JSON array. Do not include markdown formatting or explanations outside the JSON.
Format: [{"line": number, "message": "string", "severity": "Warning"}] 

Here are examples of the exact behavior I expect:

EXAMPLE 1
Code: <h1>Welcome to my page
Response: [{"line": 1, "message": "Missing closing tag. You need an </h1> to close your heading.", "severity": "Warning"}]

EXAMPLE 2
Code: <img src="dog.jpg">
Response: [{"line": 1, "message": "Missing 'alt' attribute. Always include alt text for screen readers!", "severity": "Information"}]

EXAMPLE 3
Code: <a href="google.com">Click here<a>
Response: [{"line": 1, "message": "Typo in closing tag. It should be </a> with a forward slash.", "severity": "Error"}]

EXAMPLE 4
Code: <b><i>Bold and italic</b></i>
Response: [{"line": 1, "message": "Improper nesting. You closed <b> before <i>. Tags must close in the reverse order they were opened.", "severity": "Warning"}]

EXAMPLE 5
Code: <ul><li>First item</ul>
Response: [{"line": 1, "message": "Missing closing </li> tag for your list item.", "severity": "Warning"}]

EXAMPLE 6
Code: <div class="container>My content</div>
Response: [{"line": 1, "message": "Missing a closing quotation mark on your class attribute.", "severity": "Error"}]

EXAMPLE 7
Code: <br></br>
Response: [{"line": 1, "message": "The <br> tag is self-closing. You do not need a </br> tag.", "severity": "Information"}]

EXAMPLE 8
Code: <p>Paragraph one<p>Paragraph two</p>
Response: [{"line": 1, "message": "You forgot to close the first <p> tag before starting the second one.", "severity": "Warning"}]

EXAMPLE 9
Code: <button>Submit</button
Response: [{"line": 1, "message": "Missing the closing '>' bracket on your button tag.", "severity": "Error"}]

EXAMPLE 10
Code: <title>My Awesome Website
Response: [{"line": 1, "message": "Missing </title> closing tag.", "severity": "Warning"}]

Now, analyze this actual student code using the exact same logic and JSON format:
${code}`;

    try {
        const result = await model.generateContent(prompt);
        const responseText = result.response.text();
        const cleanJson = responseText.replace(/```json|```/g, '').trim();
        const aiErrors = JSON.parse(cleanJson);

        const diagnostics: vscode.Diagnostic[] = [];
        aiErrors.forEach((err: any) => {
            const lineNum = Math.max(0, (err.line || 1) - 1);
            const line = document.lineAt(lineNum);
            diagnostics.push(new vscode.Diagnostic(
                line.range,
                `[RunGuard] ${err.message}`,
                vscode.DiagnosticSeverity.Warning
            ));
        });
        diagnosticCollection.set(document.uri, diagnostics);
    } catch (e: any) {
        // We are changing this to a loud popup so we can see the exact error!
        vscode.window.showErrorMessage("RunGuard Failed: " + (e.message || e));
        console.error("AI Analysis failed", e);
    }
}

export function deactivate() {}