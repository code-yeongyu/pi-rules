// Native no-cond-assign only checks conditions. An assignment used as an
// argument, initializer or operand is also an accidental side effect.
export default {
	meta: { name: "project" },
	rules: {
		"no-assign-in-expressions": {
			meta: { type: "problem" },
			create(context) {
				return {
					AssignmentExpression(node) {
						const { parent } = node;
						if (parent.type === "ExpressionStatement") return;
						if (parent.type === "ForStatement" && (parent.init === node || parent.update === node)) return;
						context.report({ node, message: "Move this assignment to its own statement." });
					},
				};
			},
		},
	},
};
