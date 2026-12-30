# Agent rules

- State a fact about the code in a name, a type or a test, not in a comment: a comment that explains odd behavior marks a defect to fix. A file header may say what the file is for and how a person uses it; a test file has no comment at all. Older comments are debt, not a model. `mise run check` fails on a new comment. Exempt: the paths in `.mise/comment-exempt.json`.
