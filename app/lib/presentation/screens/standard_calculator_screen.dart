import 'package:flutter/material.dart';
import '../../domain/calculator_engine.dart';
import '../widgets/display.dart';
import '../widgets/keypad.dart';

class StandardCalculatorScreen extends StatefulWidget {
  final ValueChanged<CalculationResult>? onCalculationComplete;

  const StandardCalculatorScreen({super.key, this.onCalculationComplete});

  @override
  State<StandardCalculatorScreen> createState() => _StandardCalculatorScreenState();
}

class _StandardCalculatorScreenState extends State<StandardCalculatorScreen> {
  String _expression = '';
  String _resultPreview = '0';
  bool _isEvaluated = false;

  void _handleKeyPress(String action) {
    setState(() {
      if (action == 'CLEAR') {
        _expression = '';
        _resultPreview = '0';
        _isEvaluated = false;
        return;
      }

      if (action == 'BACKSPACE') {
        if (_expression.isNotEmpty) {
          _expression = _expression.substring(0, _expression.length - 1);
          _updatePreview();
        }
        return;
      }

      if (action == 'EQUALS') {
        if (_expression.isEmpty) return;
        final eval = CalculatorEngine.evaluate(_expression);
        _resultPreview = eval.result;
        _isEvaluated = true;
        if (widget.onCalculationComplete != null && !eval.isError) {
          widget.onCalculationComplete!(eval);
        }
        return;
      }

      if (action == 'PAREN') {
        int openParen = '('.allMatches(_expression).length;
        int closeParen = ')'.allMatches(_expression).length;
        if (_expression.isEmpty) {
          _expression += '(';
        } else {
          final lastChar = _expression[_expression.length - 1];
          if (openParen > closeParen && !_isOperator(lastChar) && lastChar != '(') {
            _expression += ')';
          } else {
            _expression += '(';
          }
        }
        _updatePreview();
        return;
      }

      if (_isEvaluated) {
        if (_isOperator(action)) {
          _expression = _resultPreview + action;
        } else {
          _expression = action;
        }
        _isEvaluated = false;
      } else {
        _expression += action;
      }

      _updatePreview();
    });
  }

  bool _isOperator(String ch) {
    return ['+', '−', '×', '÷'].contains(ch);
  }

  void _updatePreview() {
    if (_expression.trim().isEmpty) {
      _resultPreview = '0';
      return;
    }
    final eval = CalculatorEngine.evaluate(_expression);
    if (!eval.isError) {
      _resultPreview = eval.result;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Calculator'),
        actions: [
          IconButton(
            icon: const Icon(Icons.backspace_outlined),
            onPressed: () => _handleKeyPress('BACKSPACE'),
            tooltip: 'Backspace',
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              // Display Section
              Expanded(
                flex: 2,
                child: DisplayWidget(
                  expression: _expression,
                  resultPreview: _resultPreview,
                ),
              ),
              const SizedBox(height: 16),
              // Keypad Section
              Expanded(
                flex: 5,
                child: KeypadWidget(onKeyPress: _handleKeyPress),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
