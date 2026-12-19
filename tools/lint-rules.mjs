// Only checks without an equivalent built-in Bun rule belong here.
function rule(create) {
	return { meta: { type: "problem" }, create };
}

function isFunction(node) {
	return ["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"].includes(node.type);
}

function enclosingFunction(node, skipArrows = false) {
	for (let owner = node.parent; owner; owner = owner.parent) {
		if (isFunction(owner) && !(skipArrows && owner.type === "ArrowFunctionExpression")) return owner;
	}
}

function mismatchedCase(call, literal) {
	if (call.type !== "CallExpression" || call.callee.type !== "MemberExpression" || call.callee.computed) return false;
	if (literal.type !== "Literal" || typeof literal.value !== "string") return false;
	const method = call.callee.property.name;
	return (
		(method === "toLowerCase" && literal.value !== literal.value.toLowerCase()) ||
		(method === "toUpperCase" && literal.value !== literal.value.toUpperCase())
	);
}

function isLoopTail(statement) {
	let child = statement;
	for (let parent = child.parent; parent; parent = parent.parent) {
		if (parent.type === "BlockStatement" && parent.body.at(-1) !== child) return false;
		if (!["BlockStatement", "IfStatement"].includes(parent.type)) {
			if (
				!["WhileStatement", "DoWhileStatement", "ForStatement", "ForOfStatement", "ForInStatement"].includes(
					parent.type,
				)
			) {
				return false;
			}
			return !statement.label || parent.parent.label?.name === statement.label.name;
		}
		child = parent;
	}
	return false;
}

export default {
	meta: { name: "project" },
	rules: {
		// Native no-cond-assign misses arguments, initializers and operands.
		"no-assign-in-expressions": rule((context) => ({
			AssignmentExpression(node) {
				const { parent } = node;
				if (parent.type === "ExpressionStatement") return;
				if (parent.type === "ForStatement" && (parent.init === node || parent.update === node)) return;
				context.report({ node, message: "Move this assignment to its own statement." });
			},
		})),
		"no-implicit-any-let": rule((context) => ({
			VariableDeclarator(node) {
				if (node.init || node.id.type !== "Identifier" || node.id.typeAnnotation || node.parent.declare) return;
				if (["ForInStatement", "ForOfStatement"].includes(node.parent.parent.type)) return;
				if (context.filename.endsWith(".ts")) context.report({ node, message: "Add a type or an initializer." });
			},
		})),
		"no-void-type-return": rule((context) => ({
			ReturnStatement(node) {
				if (!node.argument) return;
				const owner = enclosingFunction(node);
				if (owner?.returnType?.typeAnnotation.type === "TSVoidKeyword") {
					context.report({ node, message: "Return without a value from a void function." });
				}
			},
		})),
		// Bun defers getters to tsc in TS files. TS2378/TS7030 cover missing
		// returns and fallthrough, but a bare return is accepted by TypeScript.
		"no-bare-getter-return": rule((context) => ({
			ReturnStatement(node) {
				if (!node.argument && enclosingFunction(node)?.parent.kind === "get") {
					context.report({ node, message: "Return a value from the getter." });
				}
			},
		})),
		"no-string-case-mismatch": rule((context) => ({
			BinaryExpression(node) {
				if (!["===", "!==", "==", "!="].includes(node.operator)) return;
				if (mismatchedCase(node.left, node.right) || mismatchedCase(node.right, node.left)) {
					context.report({ node, message: "Match the literal to the string case conversion." });
				}
			},
		})),
		"no-empty-type-parameters": rule((context) => ({
			"TSInterfaceDeclaration, TSTypeAliasDeclaration"(node) {
				// Bun omits an empty type parameter list from the AST, but keeps the tokens.
				if (node.typeParameters?.params.length) return;
				const token = context.sourceCode.getTokenAfter(node.id);
				if (token?.value === "<" && context.sourceCode.getTokenAfter(token)?.value === ">") {
					context.report({ node, message: "Remove the empty type parameter list." });
				}
			},
		})),
		"no-dynamic-namespace-import-access": rule((context) => ({
			ImportNamespaceSpecifier(node) {
				const [binding] = context.sourceCode.getDeclaredVariables(node);
				for (const { identifier } of binding?.references ?? []) {
					const member = identifier.parent;
					if (member.type === "MemberExpression" && member.object === identifier && member.computed) {
						context.report({ node: member, message: "Access namespace imports statically." });
					}
				}
			},
		})),
		"no-flat-map-identity": rule((context) => ({
			"CallExpression[callee.computed=false][callee.property.name='flatMap']"(node) {
				const [callback] = node.arguments;
				if (!callback || !isFunction(callback) || callback.async || callback.generator) return;
				const [arg] = callback.params;
				if (arg?.type !== "Identifier") return;
				let result = callback.body;
				if (
					result.type === "BlockStatement" &&
					result.body.length === 1 &&
					result.body[0].type === "ReturnStatement"
				) {
					result = result.body[0].argument;
				}
				if (result?.type === "Identifier" && result.name === arg.name) {
					context.report({ node, message: "Use flat() instead of flatMap with an identity callback." });
				}
			},
		})),
		"no-useless-string-raw": rule((context) => ({
			"TaggedTemplateExpression[tag.computed=false][tag.object.name='String'][tag.property.name='raw']"(node) {
				if (node.quasi.quasis.every((part) => !part.value.raw.includes("\\"))) {
					context.report({ node, message: "String.raw is unnecessary without escapes." });
				}
			},
		})),
		"no-useless-continue": rule((context) => ({
			ContinueStatement(node) {
				if (isLoopTail(node))
					context.report({ node, message: "Remove the redundant continue at the end of the loop." });
			},
		})),
		// prefer-arrow-callback only handles arguments, not assigned functions.
		"prefer-arrow-expression": rule((context) => {
			const needsOwnScope = new WeakSet();
			return {
				"ThisExpression, Identifier[name='arguments'], MetaProperty"(node) {
					const owner = enclosingFunction(node, true);
					if (owner) needsOwnScope.add(owner);
				},
				"FunctionExpression:exit"(node) {
					if (node.id || node.generator || needsOwnScope.has(node) || node.params[0]?.name === "this") return;
					const { parent } = node;
					if (
						parent.type === "MethodDefinition" ||
						parent.method ||
						parent.kind === "get" ||
						parent.kind === "set"
					)
						return;
					if (parent.type === "CallExpression" && parent.arguments.includes(node)) return;
					context.report({ node, message: "Use an arrow function for this anonymous function expression." });
				},
			};
		}),
		"no-this-in-static": rule((context) => ({
			"ThisExpression, Super"(node) {
				for (let owner = node.parent; owner; owner = owner.parent) {
					if (
						owner.type === "StaticBlock" ||
						owner.type === "PropertyDefinition" ||
						owner.type === "MethodDefinition"
					) {
						if (owner.static || owner.type === "StaticBlock")
							context.report({ node, message: "Use the class name here." });
						return;
					}
					if (
						isFunction(owner) &&
						owner.type !== "ArrowFunctionExpression" &&
						owner.parent.type !== "MethodDefinition"
					)
						return;
				}
			},
		})),
	},
};
