import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

enum KeyType { digit, operator, function, equals }

class KeypadButtonSpec {
  final String label;
  final KeyType type;
  final String? action;
  final int flex;

  const KeypadButtonSpec({
    required this.label,
    required this.type,
    this.action,
    this.flex = 1,
  });
}

class KeypadWidget extends StatelessWidget {
  final ValueChanged<String> onKeyPress;

  const KeypadWidget({super.key, required this.onKeyPress});

  static const List<List<KeypadButtonSpec>> layout = [
    [
      KeypadButtonSpec(label: 'C', type: KeyType.function, action: 'CLEAR'),
      KeypadButtonSpec(label: '( )', type: KeyType.function, action: 'PAREN'),
      KeypadButtonSpec(label: '%', type: KeyType.function, action: '%'),
      KeypadButtonSpec(label: '÷', type: KeyType.operator, action: '÷'),
    ],
    [
      KeypadButtonSpec(label: '7', type: KeyType.digit, action: '7'),
      KeypadButtonSpec(label: '8', type: KeyType.digit, action: '8'),
      KeypadButtonSpec(label: '9', type: KeyType.digit, action: '9'),
      KeypadButtonSpec(label: '×', type: KeyType.operator, action: '×'),
    ],
    [
      KeypadButtonSpec(label: '4', type: KeyType.digit, action: '4'),
      KeypadButtonSpec(label: '5', type: KeyType.digit, action: '5'),
      KeypadButtonSpec(label: '6', type: KeyType.digit, action: '6'),
      KeypadButtonSpec(label: '−', type: KeyType.operator, action: '−'),
    ],
    [
      KeypadButtonSpec(label: '1', type: KeyType.digit, action: '1'),
      KeypadButtonSpec(label: '2', type: KeyType.digit, action: '2'),
      KeypadButtonSpec(label: '3', type: KeyType.digit, action: '3'),
      KeypadButtonSpec(label: '+', type: KeyType.operator, action: '+'),
    ],
    [
      KeypadButtonSpec(label: '⌫', type: KeyType.function, action: 'BACKSPACE'),
      KeypadButtonSpec(label: '0', type: KeyType.digit, action: '0'),
      KeypadButtonSpec(label: '.', type: KeyType.digit, action: '.'),
      KeypadButtonSpec(label: '=', type: KeyType.equals, action: 'EQUALS'),
    ],
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      children: layout
          .map(
            (row) => Expanded(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: row
                    .map(
                      (btn) => Expanded(
                        flex: btn.flex,
                        child: Padding(
                          padding: const EdgeInsets.all(4.0),
                          child: _CalcKeyButton(
                            spec: btn,
                            onTap: () {
                              HapticFeedback.lightImpact();
                              onKeyPress(btn.action ?? btn.label);
                            },
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ),
          )
          .toList(),
    );
  }
}

class _CalcKeyButton extends StatefulWidget {
  final KeypadButtonSpec spec;
  final VoidCallback onTap;

  const _CalcKeyButton({required this.spec, required this.onTap});

  @override
  State<_CalcKeyButton> createState() => _CalcKeyButtonState();
}

class _CalcKeyButtonState extends State<_CalcKeyButton> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    Color bgColor;
    Color textColor;

    switch (widget.spec.type) {
      case KeyType.digit:
        bgColor = isDark ? const Color(0xFF243140) : Colors.white;
        textColor = isDark ? Colors.white : const Color(0xFF14202B);
        break;
      case KeyType.operator:
        bgColor = isDark ? const Color(0xFF1F3A4A) : const Color(0xFFEDF3F7);
        textColor = const Color(0xFFD9622B);
        break;
      case KeyType.function:
        bgColor = isDark ? const Color(0xFF2A3645) : const Color(0xFFE2E8F0);
        textColor = isDark ? const Color(0xFF7FA6BA) : const Color(0xFF1F3A4A);
        break;
      case KeyType.equals:
        bgColor = const Color(0xFFD9622B);
        textColor = Colors.white;
        break;
    }

    return GestureDetector(
      onTapDown: (_) => setState(() => _isPressed = true),
      onTapUp: (_) => setState(() => _isPressed = false),
      onTapCancel: () => setState(() => _isPressed = false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _isPressed ? 0.94 : 1.0,
        duration: const Duration(milliseconds: 100),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          decoration: BoxDecoration(
            color: _isPressed ? bgColor.withValues(alpha: 0.8) : bgColor,
            borderRadius: BorderRadius.circular(14),
            boxShadow: _isPressed
                ? []
                : [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.04),
                      blurRadius: 4,
                      offset: const Offset(0, 2),
                    ),
                  ],
            border: Border.all(
              color: isDark ? Colors.white10 : Colors.black.withValues(alpha: 0.06),
              width: 1,
            ),
          ),
          child: Center(
            child: Text(
              widget.spec.label,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w600,
                color: textColor,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
