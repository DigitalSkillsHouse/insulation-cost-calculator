import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../core/theme.dart';
import '../../core/phone_utils.dart';
import '../../domain/insulation_engine.dart';

class InsulationCalculatorScreen extends StatefulWidget {
  final Function(Map<String, String>)? onLeadSubmitted;

  const InsulationCalculatorScreen({
    super.key,
    this.onLeadSubmitted,
  });

  @override
  State<InsulationCalculatorScreen> createState() => _InsulationCalculatorScreenState();
}

class _InsulationCalculatorScreenState extends State<InsulationCalculatorScreen> {
  int _currentStep = 0;
  bool _isGoingForward = true;

  // Step 0: Category & Material
  String? _selectedService;
  String? _selectedMaterial;

  // Step 1: Location & Climate Zone
  final TextEditingController _zipController = TextEditingController();
  int _detectedZone = 2; // Zone 2 default fallback
  String? _selectedRVal;
  double _rMult = 1.0;

  // Step 2: Dimensions & Access
  double _sqft = 0;
  final TextEditingController _sqftController = TextEditingController();
  final TextEditingController _lengthController = TextEditingController();
  final TextEditingController _widthController = TextEditingController();
  String? _currentCondition; // 'none', 'topup', 'replace'
  String? _accessType;       // 'easy', 'tight'

  // Step 3: Add-ons
  final Set<String> _selectedAddons = {};

  // Step 5: Contact Lead Request
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  bool _isSubmitting = false;
  bool _submitSuccess = false;

  InsulationEstimateResult? _result;
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _recalculate();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _zipController.dispose();
    _sqftController.dispose();
    _lengthController.dispose();
    _widthController.dispose();
    _nameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  void _resetWizard() {
    setState(() {
      _isGoingForward = false;
      _currentStep = 0;
      _selectedService = null;
      _selectedMaterial = null;
      _zipController.clear();
      _zipStatusMsg = null;
      _zipStatusIsSuccess = false;
      _isDetectingZip = false;
      _detectedZone = 2;
      _selectedRVal = null;
      _rMult = 1.0;
      _sqft = 0;
      _sqftController.clear();
      _lengthController.clear();
      _widthController.clear();
      _currentCondition = null;
      _accessType = null;
      _selectedAddons.clear();
      _nameController.clear();
      _phoneController.clear();
      _emailController.clear();
      _isSubmitting = false;
      _submitSuccess = false;
    });
    _recalculate();
  }

  void _updateSqftFromDimensions() {
    final l = double.tryParse(_lengthController.text.trim()) ?? 0;
    final w = double.tryParse(_widthController.text.trim()) ?? 0;
    if (l > 0 && w > 0) {
      final total = l * w;
      if (total >= 100 && total <= 10000) {
        setState(() {
          _sqft = total;
          _sqftController.text = total.round().toString();
        });
        _recalculate();
      }
    }
  }

  void _recalculate() {
    final currMult = _currentCondition == 'topup' ? 0.75 : 1.0;
    final accMult = _accessType == 'tight' ? 1.15 : 1.0;

    setState(() {
      _result = InsulationEngine.calculate(
        serviceId: _selectedService,
        materialId: _selectedMaterial,
        sqft: _sqft > 0 ? _sqft : 1500, // Safe default for cost preview if 0
        currentMult: currMult,
        accessMult: accMult,
        rMult: _rMult,
        addons: _selectedAddons.toList(),
      );
    });
  }

  bool _isDetectingZip = false;
  String? _zipStatusMsg;
  bool _zipStatusIsSuccess = false;

  void _onZipChanged(String val) {
    final clean = val.replaceAll(RegExp(r'\D'), '');
    if (clean.length < 5) {
      setState(() {
        _isDetectingZip = false;
        _zipStatusMsg = null;
        _zipStatusIsSuccess = false;
      });
      return;
    }

    setState(() {
      _isDetectingZip = true;
      _zipStatusMsg = '⏳ Detecting climate zone...';
    });

    Future.delayed(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      final zone = InsulationEngine.detectZoneByZip(clean);
      final zoneInfo = InsulationEngine.climateZoneData[zone];
      final zoneName = zoneInfo?['name'] ?? 'Zone $zone';
      setState(() {
        _isDetectingZip = false;
        _detectedZone = zone;
        _zipStatusIsSuccess = true;
        _zipStatusMsg = '✓ Zone $zone detected ($zoneName)';

        if (zoneInfo != null) {
          final options = zoneInfo['options'] as List;
          if (options.isNotEmpty && _selectedRVal != null) {
            final matched = options.firstWhere((o) => o['rval'] == _selectedRVal, orElse: () => options[0]);
            _rMult = (matched['mult'] as num).toDouble();
          }
        }
      });
      _recalculate();
    });
  }

  Future<void> _submitLead() async {
    final name = _nameController.text.trim();
    final phone = _phoneController.text.trim();
    final email = _emailController.text.trim();

    if (name.isEmpty || phone.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter your full name and phone number.')),
      );
      return;
    }

    if (phone.length < 7) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a valid phone number.')),
      );
      return;
    }

    if (email.isNotEmpty && (!email.contains('@') || !email.contains('.'))) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a valid email address.')),
      );
      return;
    }

    setState(() => _isSubmitting = true);

    final payload = {
      'name': name,
      'phone': phone,
      'email': email,
      'service': _selectedService,
      'material': _selectedMaterial,
      'sqft': _sqft,
      'climate_zone': 'Zone $_detectedZone',
      'rval': 'R-$_selectedRVal',
      'addons': _selectedAddons.toList(),
      'est_range': _result?.formattedRange ?? '',
      'zip': _zipController.text.trim(),
      'source_page': 'Flutter Mobile App',
      'source_url': 'app://insulation-calculator',
    };

    final ok = await InsulationEngine.submitLeadToSupabase(payload);

    setState(() {
      _isSubmitting = false;
      _submitSuccess = ok;
    });

    if (ok) {
      if (widget.onLeadSubmitted != null && _result != null) {
        widget.onLeadSubmitted!({
          'title': '${InsulationEngine.services[_selectedService]?.label ?? _selectedService} (${_sqft.round()} sq ft)',
          'range': _result!.formattedRange,
        });
      }
    } else {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Submission failed. Please check your network connection and try again.'),
            backgroundColor: Colors.redAccent,
          ),
        );
      }
    }
  }

  void _goToStep(int targetStep) {
    if (targetStep == _currentStep) return;
    setState(() {
      _isGoingForward = targetStep > _currentStep;
      _currentStep = targetStep;
    });
    _scrollToTop();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return SingleChildScrollView(
      controller: _scrollController,
      physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Step Progress Bar
          _buildProgressBar(),
          const SizedBox(height: 16),

          // Active Wizard Step
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 220),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            transitionBuilder: (Widget child, Animation<double> animation) {
              return FadeTransition(
                opacity: CurvedAnimation(parent: animation, curve: Curves.easeInOut),
                child: SlideTransition(
                  position: Tween<Offset>(
                    begin: _isGoingForward ? const Offset(0.05, 0.0) : const Offset(-0.05, 0.0),
                    end: Offset.zero,
                  ).animate(CurvedAnimation(parent: animation, curve: Curves.easeOutCubic)),
                  child: child,
                ),
              );
            },
            child: KeyedSubtree(
              key: ValueKey<int>(_currentStep),
              child: _buildCurrentStep(isDark),
            ),
          ),
          const SizedBox(height: 24),

          // Bottom Navigation Buttons
          _buildNavigationButtons(),
        ],
      ),
    );
  }

  Widget _buildProgressBar() {
    final stepLabels = ['Service', 'Location', 'Dimensions', 'Add-ons', 'Summary', 'Get Quote'];
    final progressVal = (_currentStep + 1) / stepLabels.length;

    return GlassCard(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Step ${_currentStep + 1} of ${stepLabels.length} — ${stepLabels[_currentStep]}',
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.primaryNavy,
                ),
              ),
              InkWell(
                onTap: _resetWizard,
                borderRadius: BorderRadius.circular(6),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.refresh, size: 14, color: AppTheme.accentOrange),
                      SizedBox(width: 4),
                      Text(
                        'Start Over',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.accentOrange,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
              value: progressVal,
              minHeight: 6,
              backgroundColor: Colors.grey.withOpacity(0.15),
              valueColor: const AlwaysStoppedAnimation<Color>(AppTheme.accentOrange),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: List.generate(stepLabels.length, (index) {
              final isActive = index == _currentStep;
              final isDone = index < _currentStep;

              return InkWell(
                onTap: () {
                  if (index <= _currentStep || isDone) {
                    _goToStep(index);
                  }
                },
                borderRadius: BorderRadius.circular(14),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isActive
                        ? AppTheme.accentOrange
                        : (isDone
                            ? AppTheme.primaryNavy
                            : Colors.grey.withOpacity(0.2)),
                    boxShadow: isActive
                        ? [
                            BoxShadow(
                              color: AppTheme.accentOrange.withOpacity(0.4),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            )
                          ]
                        : null,
                  ),
                  child: Center(
                    child: isDone
                        ? const Icon(Icons.check, size: 14, color: Colors.white)
                        : Text(
                            '${index + 1}',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: isActive ? Colors.white : AppTheme.textMuted,
                            ),
                          ),
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }

  Widget _buildCurrentStep(bool isDark) {
    switch (_currentStep) {
      case 0:
        return _buildStep0ServiceSelection(isDark);
      case 1:
        return _buildStep1LocationSelection(isDark);
      case 2:
        return _buildStep2DimensionsSelection(isDark);
      case 3:
        return _buildStep3AddonSelection(isDark);
      case 4:
        return _buildStep4SummaryQuoteCard(isDark);
      case 5:
        return _buildStep5LeadForm(isDark);
      default:
        return Container();
    }
  }

  // --- Step 0: Category & Material Selection ---
  Widget _buildStep0ServiceSelection(bool isDark) {
    final services = InsulationEngine.services;

    final Map<String, Map<String, dynamic>> categoryBadges = {
      'attic': {'tag': 'MOST POPULAR', 'color': AppTheme.accentOrange},
      'spray': {'tag': 'MAX EFFICIENCY', 'color': const Color(0xFF10B981)},
      'blown': {'tag': 'BEST VALUE', 'color': const Color(0xFF2563EB)},
      'commercial': {'tag': 'HEAVY DUTY', 'color': const Color(0xFF8B5CF6)},
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 1: Select Insulation Category',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 6),
        const Text(
          'Choose the type of insulation service for your project.',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        ...services.entries.map((entry) {
          final sKey = entry.key;
          final sVal = entry.value;
          final isSelected = _selectedService == sKey;
          final badge = categoryBadges[sKey];

          return Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              curve: Curves.easeInOut,
              decoration: BoxDecoration(
                color: isSelected
                    ? AppTheme.accentOrange.withOpacity(0.08)
                    : Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                  width: isSelected ? 2 : 1,
                ),
                boxShadow: [
                  BoxShadow(
                    color: isSelected
                        ? AppTheme.accentOrange.withOpacity(0.15)
                        : Colors.black.withOpacity(0.03),
                    blurRadius: isSelected ? 12 : 6,
                    offset: const Offset(0, 3),
                  )
                ],
              ),
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: () {
                    setState(() {
                      _selectedService = sKey;
                      _selectedMaterial = null;
                    });
                    _recalculate();
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? AppTheme.accentOrange
                                : AppTheme.primaryNavy.withOpacity(0.06),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Icon(
                            _getCategoryIcon(sKey),
                            size: 24,
                            color: isSelected ? Colors.white : AppTheme.primaryNavy,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      sVal.label,
                                      style: TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.bold,
                                        color: isSelected ? AppTheme.accentOrange : AppTheme.primaryNavy,
                                      ),
                                    ),
                                  ),
                                  if (badge != null) ...[
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                      decoration: BoxDecoration(
                                        color: (badge['color'] as Color).withOpacity(0.12),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        badge['tag'] as String,
                                        style: TextStyle(
                                          fontSize: 9,
                                          fontWeight: FontWeight.bold,
                                          color: badge['color'] as Color,
                                          letterSpacing: 0.5,
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                sVal.prompt,
                                style: const TextStyle(fontSize: 12, color: AppTheme.textMuted),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          width: 22,
                          height: 22,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isSelected ? AppTheme.accentOrange : Colors.transparent,
                            border: Border.all(
                              color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.4),
                              width: 2,
                            ),
                          ),
                          child: isSelected
                              ? const Icon(Icons.check, size: 14, color: Colors.white)
                              : null,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
        AnimatedSize(
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeInOut,
          child: _selectedService == null || services[_selectedService] == null
              ? const SizedBox.shrink()
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(Icons.tune, size: 16, color: AppTheme.accentOrange),
                        const SizedBox(width: 6),
                        Text(
                          'Select ${services[_selectedService]!.label} Material:',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    ...services[_selectedService]!.materials.map((m) {
                      final isMatSelected = _selectedMaterial == m.id;

                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          decoration: BoxDecoration(
                            color: isMatSelected
                                ? AppTheme.accentOrange.withOpacity(0.06)
                                : Colors.grey.withOpacity(0.04),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: isMatSelected
                                  ? AppTheme.accentOrange
                                  : Colors.grey.withOpacity(0.2),
                              width: isMatSelected ? 1.5 : 1,
                            ),
                          ),
                          child: Material(
                            color: Colors.transparent,
                            child: InkWell(
                              onTap: () {
                                setState(() => _selectedMaterial = m.id);
                                _recalculate();
                              },
                              borderRadius: BorderRadius.circular(10),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                child: Row(
                                  children: [
                                    Radio<String>(
                                      value: m.id,
                                      groupValue: _selectedMaterial,
                                      activeColor: AppTheme.accentOrange,
                                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                      onChanged: (val) {
                                        if (val != null) {
                                          setState(() => _selectedMaterial = val);
                                          _recalculate();
                                        }
                                      },
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            m.title,
                                            style: TextStyle(
                                              fontSize: 14,
                                              fontWeight: FontWeight.bold,
                                              color: isMatSelected ? AppTheme.accentOrange : AppTheme.primaryNavy,
                                            ),
                                          ),
                                          Text(
                                            m.desc,
                                            style: const TextStyle(fontSize: 11, color: AppTheme.textMuted),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                      decoration: BoxDecoration(
                                        color: AppTheme.primaryNavy.withOpacity(0.06),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        '\$${m.low.toStringAsFixed(2)} - \$${m.high.toStringAsFixed(2)}/sq ft',
                                        style: const TextStyle(
                                          fontSize: 10,
                                          fontWeight: FontWeight.bold,
                                          color: AppTheme.primaryNavy,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ],
                ),
        ),
      ],
    );
  }

  // --- Step 1: Location & Climate Zone ---
  Widget _buildStep1LocationSelection(bool isDark) {
    final zoneInfo = InsulationEngine.climateZoneData[_detectedZone];
    final options = zoneInfo?['options'] as List? ?? [];
    final showZoneDetails = _zipStatusMsg != null || _zipController.text.length >= 5;

    final zoneOptions = [
      {'val': 1, 'label': 'Zone 1 — Very Hot (Hawaii, Puerto Rico)'},
      {'val': 2, 'label': 'Zone 2 — Hot-Humid (Houston, Miami, Phoenix)'},
      {'val': 3, 'label': 'Zone 3 — Warm (Atlanta, Dallas, Los Angeles)'},
      {'val': 4, 'label': 'Zone 4 — Mixed (Seattle, Nashville, Baltimore)'},
      {'val': 5, 'label': 'Zone 5 — Cool (Chicago, Detroit, Denver)'},
      {'val': 6, 'label': 'Zone 6 — Cold (Minneapolis, Salt Lake City)'},
      {'val': 7, 'label': 'Zone 7 — Very Cold (Fairbanks, International Falls)'},
      {'val': 8, 'label': 'Zone 8 — Subarctic (Northern Alaska)'},
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 2: Location & Climate R-Value',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 6),
        const Text(
          'Enter your 5-digit ZIP code — we\'ll detect your IECC climate zone and show the right R-value targets.',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: Colors.grey.withOpacity(0.2)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.03),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Your ZIP Code', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _zipController,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      maxLength: 5,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, letterSpacing: 1.2),
                      decoration: InputDecoration(
                        hintText: 'e.g. 77001',
                        counterText: '',
                        isDense: true,
                        prefixIcon: const Icon(Icons.location_on_outlined, size: 20),
                        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                      onChanged: _onZipChanged,
                    ),
                  ),
                  const SizedBox(width: 8),
                  InkWell(
                    onTap: () {
                      _onZipChanged(_zipController.text);
                    },
                    borderRadius: BorderRadius.circular(10),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 250),
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: _isDetectingZip
                            ? AppTheme.accentOrange
                            : (_zipStatusIsSuccess && _zipStatusMsg != null && _zipStatusMsg!.contains('✓')
                                ? const Color(0xFF10B981)
                                : AppTheme.accentOrange),
                        borderRadius: BorderRadius.circular(10),
                        boxShadow: [
                          BoxShadow(
                            color: (_zipStatusIsSuccess && _zipStatusMsg != null && _zipStatusMsg!.contains('✓')
                                    ? const Color(0xFF10B981)
                                    : AppTheme.accentOrange)
                                .withOpacity(0.3),
                            blurRadius: 6,
                            offset: const Offset(0, 2),
                          )
                        ],
                      ),
                      child: Center(
                        child: AnimatedSwitcher(
                          duration: const Duration(milliseconds: 200),
                          child: _isDetectingZip
                              ? const SizedBox(
                                  key: ValueKey('spin'),
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.5,
                                    color: Colors.white,
                                  ),
                                )
                              : Icon(
                                  _zipStatusIsSuccess && _zipStatusMsg != null && _zipStatusMsg!.contains('✓')
                                      ? Icons.check
                                      : Icons.arrow_forward,
                                  key: ValueKey(_zipStatusIsSuccess && _zipStatusMsg != null ? 'check' : 'arrow'),
                                  color: Colors.white,
                                  size: 20,
                                ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              AnimatedSize(
                duration: const Duration(milliseconds: 300),
                curve: Curves.easeInOut,
                child: _zipStatusMsg == null
                    ? const SizedBox.shrink()
                    : Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 250),
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          decoration: BoxDecoration(
                            color: _isDetectingZip
                                ? const Color(0x1AF59E0B)
                                : (_zipStatusIsSuccess ? const Color(0x1A10B981) : const Color(0x1AEF4444)),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(
                              color: _isDetectingZip
                                  ? const Color(0x4DF59E0B)
                                  : (_zipStatusIsSuccess ? const Color(0x4D10B981) : const Color(0x4DEF4444)),
                            ),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                _isDetectingZip
                                    ? Icons.hourglass_empty
                                    : (_zipStatusIsSuccess ? Icons.check_circle_outline : Icons.error_outline),
                                size: 18,
                                color: _isDetectingZip
                                    ? const Color(0xFFD97706)
                                    : (_zipStatusIsSuccess ? const Color(0xFF10B981) : const Color(0xFFEF4444)),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  _zipStatusMsg!,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.bold,
                                    color: _isDetectingZip
                                        ? const Color(0xFFD97706)
                                        : (_zipStatusIsSuccess ? const Color(0xFF10B981) : const Color(0xFFEF4444)),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
              ),
              AnimatedSize(
                duration: const Duration(milliseconds: 300),
                curve: Curves.easeInOut,
                child: !showZoneDetails
                    ? const SizedBox.shrink()
                    : Padding(
                        padding: const EdgeInsets.only(top: 14),
                        child: DropdownButtonFormField<int>(
                          value: _detectedZone,
                          isExpanded: true,
                          decoration: InputDecoration(
                            labelText: 'Not your zone? Select from list:',
                            isDense: true,
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                          ),
                          items: zoneOptions.map((z) {
                            return DropdownMenuItem<int>(
                              value: z['val'] as int,
                              child: Text(
                                z['label'] as String,
                                style: const TextStyle(fontSize: 12),
                                overflow: TextOverflow.ellipsis,
                              ),
                            );
                          }).toList(),
                          onChanged: (newZone) {
                            if (newZone != null) {
                              setState(() {
                                _detectedZone = newZone;
                                final zInfo = InsulationEngine.climateZoneData[newZone];
                                final zName = zInfo?['name'] ?? 'Zone $newZone';
                                _zipStatusMsg = '✓ Zone $newZone selected ($zName)';
                                _zipStatusIsSuccess = true;
                              });
                              _recalculate();
                            }
                          },
                        ),
                      ),
              ),
            ],
          ),
        ),
        AnimatedSize(
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeInOut,
          child: !showZoneDetails
              ? const SizedBox.shrink()
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const SizedBox(height: 16),
                    const Text(
                      'Select Thermal Resistance (R-Value Target)',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 10),
                    ...options.map((opt) {
                      final rval = opt['rval'] as String;
                      final mult = (opt['mult'] as num).toDouble();
                      final desc = opt['desc'] as String;
                      final isSelected = _selectedRVal == rval;

                      String tag = 'RECOMMENDED';
                      Color badgeColor = const Color(0xFF10B981);
                      if (desc.toLowerCase().contains('code minimum')) {
                        tag = 'CODE MINIMUM';
                        badgeColor = AppTheme.accentOrange;
                      } else if (desc.toLowerCase().contains('maximum')) {
                        tag = 'MAX SAVINGS';
                        badgeColor = const Color(0xFF2563EB);
                      } else if (desc.toLowerCase().contains('below code')) {
                        tag = 'BASIC';
                        badgeColor = Colors.grey;
                      }

                      return Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? AppTheme.accentOrange.withOpacity(0.08)
                                : Colors.white,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                              width: isSelected ? 2 : 1,
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: isSelected
                                    ? AppTheme.accentOrange.withOpacity(0.15)
                                    : Colors.black.withOpacity(0.03),
                                blurRadius: isSelected ? 10 : 4,
                                offset: const Offset(0, 2),
                              ),
                            ],
                          ),
                          child: Material(
                            color: Colors.transparent,
                            child: InkWell(
                              onTap: () {
                                setState(() {
                                  _selectedRVal = rval;
                                  _rMult = mult;
                                });
                                _recalculate();
                              },
                              borderRadius: BorderRadius.circular(12),
                              child: Padding(
                                padding: const EdgeInsets.all(14),
                                child: Row(
                                  children: [
                                    AnimatedContainer(
                                      duration: const Duration(milliseconds: 200),
                                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                      decoration: BoxDecoration(
                                        color: isSelected ? AppTheme.accentOrange : AppTheme.primaryNavy.withOpacity(0.08),
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'R-$rval',
                                        style: TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.bold,
                                          color: isSelected ? Colors.white : AppTheme.primaryNavy,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Container(
                                                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                                decoration: BoxDecoration(
                                                  color: badgeColor.withOpacity(0.12),
                                                  borderRadius: BorderRadius.circular(4),
                                                ),
                                                child: Text(
                                                  tag,
                                                  style: TextStyle(
                                                    fontSize: 9,
                                                    fontWeight: FontWeight.bold,
                                                    color: badgeColor,
                                                    letterSpacing: 0.5,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                          const SizedBox(height: 4),
                                          Text(
                                            desc,
                                            style: const TextStyle(fontSize: 12, color: AppTheme.textMuted),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    AnimatedContainer(
                                      duration: const Duration(milliseconds: 200),
                                      width: 22,
                                      height: 22,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: isSelected ? AppTheme.accentOrange : Colors.transparent,
                                        border: Border.all(
                                          color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.4),
                                          width: 2,
                                        ),
                                      ),
                                      child: isSelected
                                          ? const Icon(Icons.check, size: 14, color: Colors.white)
                                          : null,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ],
                ),
        ),
      ],
    );
  }

  // --- Step 2: Dimensions & Access ---
  Widget _buildStep2DimensionsSelection(bool isDark) {
    final presets = [800.0, 1200.0, 1500.0, 2000.0, 2500.0];

    final conditions = [
      {'id': 'none', 'title': 'None / Bare', 'desc': 'New / empty space'},
      {'id': 'topup', 'title': 'Top-up', 'desc': 'Layer over existing'},
      {'id': 'replace', 'title': 'Old — Replace', 'desc': 'Full removal needed'},
    ];

    final accessTiers = [
      {'id': 'easy', 'title': 'Standard Access', 'desc': 'Easy hatch access'},
      {'id': 'tight', 'title': 'Tight / Low Pitch', 'desc': 'Low headroom space'},
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 3: Area & Space Dimensions',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 6),
        const Text(
          'Specify the square footage of your attic or project space.',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: Colors.grey.withOpacity(0.2)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.03),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text('Square Footage:', style: TextStyle(fontWeight: FontWeight.bold)),
                  const SizedBox(width: 8),
                  Flexible(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerRight,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: _sqft > 0 ? AppTheme.accentOrange.withOpacity(0.12) : Colors.grey.withOpacity(0.1),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          _sqft > 0 ? '${_sqft.round()} sq ft' : '0 sq ft (Select below)',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.bold,
                            color: _sqft > 0 ? AppTheme.accentOrange : AppTheme.textMuted,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _sqftController,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                decoration: InputDecoration(
                  labelText: 'Custom Sq Ft (e.g. 1500)',
                  isDense: true,
                  prefixIcon: const Icon(Icons.aspect_ratio_outlined, size: 20),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                  suffixText: 'sq ft',
                ),
                onChanged: (val) {
                  final parsed = double.tryParse(val.trim());
                  if (parsed != null && parsed >= 100 && parsed <= 10000) {
                    setState(() => _sqft = parsed);
                    _recalculate();
                  }
                },
              ),
              const SizedBox(height: 8),
              Slider(
                value: (_sqft > 0 ? _sqft : 100.0).clamp(100.0, 5000.0),
                min: 100,
                max: 5000,
                divisions: 98,
                activeColor: AppTheme.accentOrange,
                inactiveColor: AppTheme.accentOrange.withOpacity(0.15),
                onChanged: (val) {
                  setState(() {
                    _sqft = val;
                    _sqftController.text = val.round().toString();
                  });
                  _recalculate();
                },
              ),
              const SizedBox(height: 6),
              const Text('Quick Presets:', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.textMuted)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: presets.map((p) {
                  final isPresetSelected = _sqft.round() == p.round();

                  return AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    decoration: BoxDecoration(
                      color: isPresetSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.08),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                        color: isPresetSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                      ),
                    ),
                    child: InkWell(
                      onTap: () {
                        setState(() {
                          _sqft = p;
                          _sqftController.text = p.round().toString();
                        });
                        _recalculate();
                      },
                      borderRadius: BorderRadius.circular(8),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        child: Text(
                          '${p.round()} sq ft',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: isPresetSelected ? Colors.white : AppTheme.primaryNavy,
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
              const Divider(height: 28),
              const Text('Not sure? Measure Length × Width:',
                  style: TextStyle(fontSize: 12, color: AppTheme.textMuted, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _lengthController,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: InputDecoration(
                        labelText: 'Length (ft)',
                        isDense: true,
                        prefixIcon: const Icon(Icons.straighten, size: 18),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      onChanged: (_) => _updateSqftFromDimensions(),
                    ),
                  ),
                  const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 8),
                    child: Text('×', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _widthController,
                      keyboardType: TextInputType.number,
                      inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                      decoration: InputDecoration(
                        labelText: 'Width (ft)',
                        isDense: true,
                        prefixIcon: const Icon(Icons.straighten, size: 18),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      onChanged: (_) => _updateSqftFromDimensions(),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        const Text('Current Insulation Condition', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        const SizedBox(height: 8),
        ...conditions.map((item) {
          final id = item['id'] as String;
          final title = item['title'] as String;
          final desc = item['desc'] as String;
          final isSelected = _currentCondition == id;

          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              decoration: BoxDecoration(
                color: isSelected ? AppTheme.accentOrange.withOpacity(0.08) : Colors.white,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                  width: isSelected ? 2 : 1,
                ),
                boxShadow: [
                  BoxShadow(
                    color: isSelected ? AppTheme.accentOrange.withOpacity(0.12) : Colors.black.withOpacity(0.02),
                    blurRadius: isSelected ? 8 : 4,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: () {
                    setState(() {
                      _currentCondition = id;
                      if (id == 'replace') {
                        _selectedAddons.add('removal');
                      }
                    });
                    _recalculate();
                  },
                  borderRadius: BorderRadius.circular(10),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                title,
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.bold,
                                  color: isSelected ? AppTheme.accentOrange : AppTheme.primaryNavy,
                                ),
                              ),
                              Text(desc, style: const TextStyle(fontSize: 11, color: AppTheme.textMuted)),
                            ],
                          ),
                        ),
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          width: 22,
                          height: 22,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isSelected ? AppTheme.accentOrange : Colors.transparent,
                            border: Border.all(
                              color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.4),
                              width: 2,
                            ),
                          ),
                          child: isSelected ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        }).toList(),
        const SizedBox(height: 16),
        const Text('Attic Access Difficulty', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        const SizedBox(height: 8),
        Row(
          children: accessTiers.map((item) {
            final id = item['id'] as String;
            final title = item['title'] as String;
            final desc = item['desc'] as String;
            final isSelected = _accessType == id;

            return Expanded(
              child: Padding(
                padding: const EdgeInsets.only(right: 6),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  decoration: BoxDecoration(
                    color: isSelected ? AppTheme.accentOrange.withOpacity(0.08) : Colors.white,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: isSelected ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                      width: isSelected ? 2 : 1,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: isSelected ? AppTheme.accentOrange.withOpacity(0.12) : Colors.black.withOpacity(0.02),
                        blurRadius: isSelected ? 8 : 4,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Material(
                    color: Colors.transparent,
                    child: InkWell(
                      onTap: () {
                        setState(() => _accessType = id);
                        _recalculate();
                      },
                      borderRadius: BorderRadius.circular(10),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                        child: Column(
                          children: [
                            Text(
                              title,
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                                color: isSelected ? AppTheme.accentOrange : AppTheme.primaryNavy,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              desc,
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 10, color: AppTheme.textMuted),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }

  // --- Step 3: Add-ons ---
  Widget _buildStep3AddonSelection(bool isDark) {
    final addons = [
      {
        'id': 'removal',
        'title': 'Old Insulation Removal',
        'desc': 'Vacuum out old insulation & sanitize attic floor.',
        'rate': '\$1.20 – \$2.20 / sq ft',
        'icon': Icons.cleaning_services_outlined,
        'tag': 'HYGIENE & IAQ',
        'tagColor': const Color(0xFFEF4444),
      },
      {
        'id': 'airseal',
        'title': 'Attic Air Sealing',
        'desc': 'Seal electrical penetrations, top plates, and gaps.',
        'rate': '\$0.35 – \$0.75 / sq ft',
        'icon': Icons.air_outlined,
        'tag': 'AIR LEAKAGE CONTROL',
        'tagColor': const Color(0xFF10B981),
      },
      {
        'id': 'radiant',
        'title': 'Radiant Barrier Foil',
        'desc': 'Reflect up to 96% of radiant solar heat.',
        'rate': '\$0.75 – \$1.25 / sq ft',
        'icon': Icons.wb_sunny_outlined,
        'tag': 'HEAT SHIELD',
        'tagColor': const Color(0xFF2563EB),
      },
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 4: Premium Add-on Upgrades',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 6),
        const Text(
          'Enhance energy performance and IAQ with recommended add-ons (optional).',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        ...addons.map((item) {
          final id = item['id'] as String;
          final title = item['title'] as String;
          final desc = item['desc'] as String;
          final rate = item['rate'] as String;
          final iconData = item['icon'] as IconData;
          final tag = item['tag'] as String;
          final tagColor = item['tagColor'] as Color;
          final isChecked = _selectedAddons.contains(id);

          return Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              decoration: BoxDecoration(
                color: isChecked
                    ? AppTheme.accentOrange.withOpacity(0.08)
                    : Colors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: isChecked ? AppTheme.accentOrange : Colors.grey.withOpacity(0.2),
                  width: isChecked ? 2 : 1,
                ),
                boxShadow: [
                  BoxShadow(
                    color: isChecked
                        ? AppTheme.accentOrange.withOpacity(0.15)
                        : Colors.black.withOpacity(0.03),
                    blurRadius: isChecked ? 10 : 4,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Material(
                color: Colors.transparent,
                child: InkWell(
                  onTap: () {
                    setState(() {
                      if (isChecked) {
                        _selectedAddons.remove(id);
                      } else {
                        _selectedAddons.add(id);
                      }
                    });
                    _recalculate();
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: isChecked
                                ? AppTheme.accentOrange
                                : AppTheme.primaryNavy.withOpacity(0.06),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Icon(
                            iconData,
                            size: 22,
                            color: isChecked ? Colors.white : AppTheme.primaryNavy,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      title,
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.bold,
                                        color: isChecked ? AppTheme.accentOrange : AppTheme.primaryNavy,
                                      ),
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: tagColor.withOpacity(0.12),
                                      borderRadius: BorderRadius.circular(4),
                                    ),
                                    child: Text(
                                      tag,
                                      style: TextStyle(
                                        fontSize: 8.5,
                                        fontWeight: FontWeight.bold,
                                        color: tagColor,
                                        letterSpacing: 0.5,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 3),
                              Text(
                                desc,
                                style: const TextStyle(fontSize: 12, color: AppTheme.textMuted),
                              ),
                              const SizedBox(height: 6),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: AppTheme.primaryNavy.withOpacity(0.05),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  rate,
                                  style: const TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.bold,
                                    color: AppTheme.accentOrange,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          width: 22,
                          height: 22,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: isChecked ? AppTheme.accentOrange : Colors.transparent,
                            border: Border.all(
                              color: isChecked ? AppTheme.accentOrange : Colors.grey.withOpacity(0.4),
                              width: 2,
                            ),
                          ),
                          child: isChecked
                              ? const Icon(Icons.check, size: 14, color: Colors.white)
                              : null,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
      ],
    );
  }

  // --- Step 4: Summary Quote Card ---
  Widget _buildStep4SummaryQuoteCard(bool isDark) {
    if (_result == null) return Container();

    final avgRate = _sqft > 0 ? (_result!.typical / _sqft).toStringAsFixed(2) : '1.85';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 5: Estimated Project Breakdown',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 6),
        const Text(
          'Review your instant local estimate summary before requesting your free advisor report.',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: AppTheme.primaryNavy,
            borderRadius: BorderRadius.circular(16),
            boxShadow: [
              BoxShadow(
                color: AppTheme.primaryNavy.withOpacity(0.3),
                blurRadius: 12,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Column(
            children: [
              const Text(
                'ESTIMATED LOCAL COST RANGE',
                style: TextStyle(color: Colors.white70, fontSize: 11, fontWeight: FontWeight.bold, letterSpacing: 1.4),
              ),
              const SizedBox(height: 10),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  _result!.formattedRange,
                  style: const TextStyle(color: AppTheme.accentOrange, fontSize: 30, fontWeight: FontWeight.bold),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.15),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: Colors.white24),
                    ),
                    child: Text(
                      'Typical Price: ${_result!.formattedTypical}',
                      style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppTheme.accentOrange.withOpacity(0.25),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppTheme.accentOrange.withOpacity(0.5)),
                    ),
                    child: Text(
                      '~\$$avgRate / sq ft',
                      style: const TextStyle(color: AppTheme.accentOrange, fontWeight: FontWeight.bold, fontSize: 12),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: Colors.grey.withOpacity(0.2)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withOpacity(0.03),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Project Specifications Summary', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
              const Divider(height: 20),
              _buildSummaryRow(
                'Category',
                _selectedService != null
                    ? (InsulationEngine.services[_selectedService]?.label ?? _selectedService!)
                    : 'Not selected',
                icon: Icons.category_outlined,
              ),
              _buildSummaryRow(
                'Material',
                _selectedMaterial ?? 'Not selected',
                icon: Icons.layers_outlined,
              ),
              _buildSummaryRow(
                'Area',
                '${_sqft.round()} sq ft',
                icon: Icons.aspect_ratio_outlined,
              ),
              _buildSummaryRow(
                'Location ZIP',
                _zipController.text.isNotEmpty ? _zipController.text : 'Not entered',
                icon: Icons.location_on_outlined,
              ),
              _buildSummaryRow(
                'Thermal Rating',
                _selectedRVal != null ? 'R-$_selectedRVal' : 'Not selected',
                icon: Icons.thermostat_outlined,
              ),
              if (_selectedAddons.isNotEmpty)
                _buildSummaryRow(
                  'Add-ons',
                  _selectedAddons.join(', '),
                  icon: Icons.extension_outlined,
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: const Color(0x1A10B981),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0x4D10B981)),
          ),
          child: const Row(
            children: [
              Icon(Icons.verified_outlined, color: Color(0xFF10B981), size: 20),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Next step: Connect directly with a certified local advisor for technical guidance & instant official quote report.',
                  style: TextStyle(fontSize: 12, color: Color(0xFF047857), fontWeight: FontWeight.bold),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  // --- Step 5: Contact Lead Form ---
  Widget _buildStep5LeadForm(bool isDark) {
    if (_submitSuccess) {
      return Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFF10B981).withOpacity(0.4), width: 1.5),
          boxShadow: [
            BoxShadow(
              color: const Color(0xFF10B981).withOpacity(0.08),
              blurRadius: 16,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFF10B981).withOpacity(0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_rounded, size: 54, color: Color(0xFF10B981)),
            ),
            const SizedBox(height: 16),
            const Text(
              'Advisor Request Received!',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppTheme.primaryNavy),
            ),
            const SizedBox(height: 8),
            const Text(
              'A certified insulation specialist will review your specs and contact you within 15 minutes with your official custom quote.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: AppTheme.textMuted, height: 1.4),
            ),
            const SizedBox(height: 18),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFF9FAFB),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: const Color(0xFFE5E7EB)),
              ),
              child: Column(
                children: [
                  _buildSuccessDetailRow(Icons.person_outline, 'Requested By', _nameController.text.trim()),
                  const Divider(height: 16),
                  _buildSuccessDetailRow(Icons.phone_iphone_outlined, 'Contact Phone', _phoneController.text.trim()),
                  if (_result?.formattedRange != null) ...[
                    const Divider(height: 16),
                    _buildSuccessDetailRow(Icons.calculate_outlined, 'Estimate Range', _result!.formattedRange),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton.icon(
                onPressed: _resetWizard,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentOrange,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  elevation: 2,
                ),
                icon: const Icon(Icons.refresh_rounded, color: Colors.white, size: 20),
                label: const Text('Start New Calculation', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
              ),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Step 6: Speak with Our Qualified & Knowledgeable Advisors',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.primaryNavy),
        ),
        const SizedBox(height: 6),
        const Text(
          'Connect directly with certified insulation advisors for free guidance, or submit your project details below.',
          style: TextStyle(fontSize: 13, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 16),
        
        // Advisor Phone Card
        Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: () => makePhoneCall('(409) 316-9957', context: context),
            borderRadius: BorderRadius.circular(12),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppTheme.accentOrange.withOpacity(0.08),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.accentOrange.withOpacity(0.35), width: 1.2),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppTheme.accentOrange,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: AppTheme.accentOrange.withOpacity(0.3),
                          blurRadius: 8,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: const Icon(Icons.phone_in_talk_rounded, color: Colors.white, size: 22),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 7,
                              height: 7,
                              decoration: const BoxDecoration(
                                color: Color(0xFF10B981),
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 5),
                            const Text(
                              'ADVISORS ONLINE • (409) 316-9957',
                              style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: Color(0xFF047857), letterSpacing: 0.5),
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Call Advisor Directly Now',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.primaryNavy),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right_rounded, color: AppTheme.accentOrange),
                ],
              ),
            ),
          ),
        ),

        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(child: Container(height: 1, color: Colors.grey.shade300)),
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 10),
              child: Text(
                'OR REQUEST FREE CALLBACK',
                style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.textMuted, letterSpacing: 0.6),
              ),
            ),
            Expanded(child: Container(height: 1, color: Colors.grey.shade300)),
          ],
        ),
        const SizedBox(height: 16),

        GlassCard(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Contact Details',
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.primaryNavy),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _nameController,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: 'Full Name *',
                  hintText: 'e.g. John Smith',
                  prefixIcon: const Icon(Icons.person_outline, size: 20),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: 'Phone Number *',
                  hintText: 'e.g. (409) 316-9957',
                  prefixIcon: const Icon(Icons.phone_iphone_outlined, size: 20),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.done,
                decoration: InputDecoration(
                  labelText: 'Email Address (Optional)',
                  hintText: 'e.g. john@example.com',
                  prefixIcon: const Icon(Icons.email_outlined, size: 20),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                ),
              ),
              const SizedBox(height: 14),
              const Row(
                children: [
                  Icon(Icons.lock_outline_rounded, size: 14, color: AppTheme.textMuted),
                  SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      'Your information is strictly confidential. No spam guarantee.',
                      style: TextStyle(fontSize: 11, color: AppTheme.textMuted),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                height: 50,
                child: ElevatedButton(
                  onPressed: _isSubmitting ? null : _submitLead,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentOrange,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    elevation: 2,
                  ),
                  child: _isSubmitting
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white),
                        )
                      : const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              'Submit Quote Request',
                              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                            ),
                            SizedBox(width: 8),
                            Icon(Icons.arrow_forward_rounded, color: Colors.white, size: 20),
                          ],
                        ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildSuccessDetailRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppTheme.textMuted),
        const SizedBox(width: 8),
        Text(label, style: const TextStyle(fontSize: 12, color: AppTheme.textMuted)),
        const Spacer(),
        Text(value, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: AppTheme.primaryNavy)),
      ],
    );
  }

  void _scrollToTop() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.jumpTo(0.0);
      }
    });
  }

  void _validateAndNextStep() {
    if (_currentStep == 0) {
      if (_selectedService == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please select an insulation category to continue.')),
        );
        return;
      }
      if (_selectedMaterial == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please select a material type to continue.')),
        );
        return;
      }
    } else if (_currentStep == 1) {
      if (_zipController.text.trim().length < 5) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please enter a 5-digit ZIP code.')),
        );
        return;
      }
      if (_selectedRVal == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please select an R-Value target to continue.')),
        );
        return;
      }
    } else if (_currentStep == 2) {
      final sqftVal = double.tryParse(_sqftController.text.trim()) ?? 0;
      if (sqftVal <= 0) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please enter valid project square footage.')),
        );
        return;
      }
      if (_currentCondition == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please select current insulation condition.')),
        );
        return;
      }
      if (_accessType == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please select access difficulty.')),
        );
        return;
      }
    }
    _goToStep(_currentStep + 1);
  }

  Widget _buildNavigationButtons() {
    return Row(
      children: [
        if (_currentStep > 0)
          Expanded(
            child: OutlinedButton(
              onPressed: () => _goToStep(_currentStep - 1),
              child: const Text('Back'),
            ),
          ),
        if (_currentStep > 0) const SizedBox(width: 12),
        if (_currentStep < 5)
          Expanded(
            child: ElevatedButton(
              onPressed: _validateAndNextStep,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentOrange,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                elevation: 2,
              ),
              child: const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    'Next Step',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                  SizedBox(width: 6),
                  Icon(Icons.arrow_forward_rounded, color: Colors.white, size: 18),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildOptionTile(String label, String value, String? currentGroup, Function(String) onSelect) {
    final isSelected = value == currentGroup;
    return Expanded(
      child: GlassCard(
        onTap: () => onSelect(value),
        borderColor: isSelected ? AppTheme.accentOrange : null,
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: isSelected ? AppTheme.accentOrange : null,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildSummaryRow(String title, String val, {IconData? icon}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 16, color: AppTheme.textMuted),
                const SizedBox(width: 6),
              ],
              Text(title, style: const TextStyle(color: AppTheme.textMuted)),
            ],
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              val,
              textAlign: TextAlign.end,
              style: const TextStyle(fontWeight: FontWeight.bold, color: AppTheme.primaryNavy),
            ),
          ),
        ],
      ),
    );
  }

  IconData _getCategoryIcon(String key) {
    switch (key) {
      case 'attic':
        return Icons.home;
      case 'spray':
        return Icons.format_paint;
      case 'blown':
        return Icons.air;
      case 'commercial':
        return Icons.business;
      default:
        return Icons.calculate;
    }
  }
}
