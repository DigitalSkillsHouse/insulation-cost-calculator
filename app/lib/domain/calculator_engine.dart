import 'package:math_expressions/math_expressions.dart';

class CalculationResult {
  final String expression;
  final String result;
  final bool isError;
  final String? errorMessage;

  CalculationResult({
    required this.expression,
    required this.result,
    this.isError = false,
    this.errorMessage,
  });
}

class CalculatorEngine {
  static final GrammarParser _parser = GrammarParser();

  static CalculationResult evaluate(String rawExpression) {
    if (rawExpression.trim().isEmpty) {
      return CalculationResult(expression: '', result: '0');
    }

    try {
      // Clean display operators into math_expressions format
      String cleanExp = rawExpression
          .replaceAll('×', '*')
          .replaceAll('÷', '/')
          .replaceAll('−', '-');

      // Convert percentage expressions (e.g. 50% -> (50/100))
      cleanExp = cleanExp.replaceAllMapped(
        RegExp(r'(\d+(?:\.\d+)?)%'),
        (match) => '(${match[1]}/100)',
      );

      Expression exp = _parser.parse(cleanExp);
      ContextModel cm = ContextModel();
      double evalResult = exp.evaluate(EvaluationType.REAL, cm);

      if (evalResult.isNaN || evalResult.isInfinite) {
        return CalculationResult(
          expression: rawExpression,
          result: 'Error',
          isError: true,
          errorMessage: 'Cannot divide by zero',
        );
      }

      // Format result nicely
      String formatted = _formatResult(evalResult);
      return CalculationResult(expression: rawExpression, result: formatted);
    } catch (e) {
      return CalculationResult(
        expression: rawExpression,
        result: 'Syntax Error',
        isError: true,
        errorMessage: e.toString(),
      );
    }
  }

  static String _formatResult(double val) {
    if (val == val.roundToDouble()) {
      return val.toInt().toString();
    }
    // Limit decimal precision to 6 decimal places max
    String res = val.toStringAsFixed(6);
    // Strip trailing zeros
    res = res.replaceAll(RegExp(r'0+$'), '');
    res = res.replaceAll(RegExp(r'\.$'), '');
    return res;
  }
}
