import 'package:flutter/material.dart';

typedef AreaPoint = ({double latitude, double longitude});

class AreaLookup extends StatefulWidget {
  const AreaLookup({
    super.key,
    required this.title,
    required this.description,
    required this.manualAction,
    required this.onLocate,
    required this.onSelect,
    this.busy = false,
    this.locationLabel = 'Use current location',
  });

  final String title;
  final String description;
  final String manualAction;
  final VoidCallback onLocate;
  final ValueChanged<AreaPoint> onSelect;
  final bool busy;
  final String locationLabel;

  @override
  State<AreaLookup> createState() => _AreaLookupState();
}

class _AreaLookupState extends State<AreaLookup> {
  final _latitude = TextEditingController();
  final _longitude = TextEditingController();
  final _form = GlobalKey<FormState>();
  final _manualEntry = ExpansibleController();

  @override
  void dispose() {
    _latitude.dispose();
    _longitude.dispose();
    _manualEntry.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(widget.title, style: theme.textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(widget.description),
            const SizedBox(height: 16),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton.tonalIcon(
                onPressed: widget.busy ? null : widget.onLocate,
                icon: const Icon(Icons.my_location_rounded),
                label: Text(widget.locationLabel),
              ),
            ),
            ExpansionTile(
              controller: _manualEntry,
              tilePadding: EdgeInsets.zero,
              title: const Text('Enter coordinates'),
              leading: const Icon(Icons.edit_location_alt_outlined),
              children: [
                Form(
                  key: _form,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _coordinate(_latitude, 'Latitude', 90),
                      const SizedBox(height: 12),
                      _coordinate(_longitude, 'Longitude', 180),
                      const SizedBox(height: 12),
                      Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: OutlinedButton(
                          onPressed: widget.busy ? null : _submit,
                          child: Text(widget.manualAction),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _submit() {
    if (_form.currentState?.validate() != true) return;
    _manualEntry.collapse();
    widget.onSelect((
      latitude: double.parse(_latitude.text),
      longitude: double.parse(_longitude.text),
    ));
  }

  Widget _coordinate(
    TextEditingController controller,
    String label,
    int limit,
  ) {
    return TextFormField(
      controller: controller,
      maxLength: 16,
      enabled: !widget.busy,
      decoration: InputDecoration(labelText: label, counterText: ''),
      keyboardType: const TextInputType.numberWithOptions(
        decimal: true,
        signed: true,
      ),
      validator: (text) {
        final value = double.tryParse(text ?? '');
        return value != null && value.isFinite && value.abs() <= limit
            ? null
            : 'Enter a value from -$limit to $limit';
      },
    );
  }
}
