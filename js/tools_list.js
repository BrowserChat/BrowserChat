let tools_list = {};

/* OpenAI compatible tool/functions */
tools_list.openai_compatible = {
    javascriptCodeExecution: {
        "type": "function",
        "function": {
            "name": "javascriptCodeExecution",
            "description": "Use this function to interact with the user's computer by executing JavaScript code.",
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "The code to be executed in the user browser. The response will be returned to you"
                    }
                },
                "required": ["code"],
                "additionalProperties": false
            }
        },
        "strict": true
    }
}




/* Google Gemini compatible tool/functions */
tools_list.google_compatible = {
    javascriptCodeExecution: {
        "functionDeclarations": [
            {
                "name": "javascriptCodeExecution",
                "description": "Use this function to interact with the user's computer by executing JavaScript code.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "code": {
                            "type": "string"
                        }
                    },
                    "required": [
                        "code"
                    ]
                }
            }
        ]
    }
}


/* Anthropic compatible tool */
tools_list.anthropic_compatible = {
    javascriptCodeExecution: {
        "name": "javascriptCodeExecution",
        "description": "Use this function to interact with the user's computer by executing JavaScript code.",
        "input_schema": {
            "type": "object",
            "properties": {
                "code": {
                    "type": "string",
                    "description": "The code to be executed in the user browser. The response will be returned to you"
                }
            },
            "required": ["code"]
        }
    }
};



tools_list.cohere_compatible = {
    javascriptCodeExecution: {
        "type": "function",
        "function": {
            "name": "javascriptCodeExecution",
            "description": "Use this function to interact with the user's computer by executing JavaScript code.",
            "parameters": {
                "type": "object",
                "properties": {
                    "code": {
                        "type": "string",
                        "description": "The code to be executed in the user browser. The response will be returned to you"
                    }
                },
                "required": ["code"]
            }
        }
    },
}