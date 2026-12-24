import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal } from 'react-native';
import { productManagementStyles as styles } from './productManagementStyles';
import { CLOTHING_COLOR_PRESETS, CLOTHING_SIZE_PRESETS, type ProductFormData } from '../utils/productFormData';

interface ProductFormModalProps {
  visible: boolean;
  isEditing: boolean;
  formData: ProductFormData;
  categories: Array<{ id: string; name: string }>;
  onFormChange: (data: ProductFormData) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

/** Add/Edit product modal — title, description, price, SKU, barcode, stock, category, image URL. */
export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  visible,
  isEditing,
  formData,
  categories,
  onFormChange,
  onCancel,
  onSubmit,
}) => {
  const [showOptional, setShowOptional] = useState(false);

  const toggleOption = (key: 'sizes' | 'colors', value: string) => {
    const current = formData[key] ?? [];
    const next = current.includes(value) ? current.filter(v => v !== value) : [...current, value];
    onFormChange({ ...formData, [key]: next });
  };

  const sizeCount = formData.sizes?.length ?? 0;
  const colorCount = formData.colors?.length ?? 0;
  const variantCount = (sizeCount || 1) * (colorCount || 1);

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.modalTitle}>{isEditing ? 'Edit Product' : 'Add New Product'}</Text>

            <Text style={styles.inputLabel}>Title *</Text>
            <TextInput
              style={styles.input}
              value={formData.title}
              onChangeText={text => onFormChange({ ...formData, title: text })}
              placeholder="Product title"
            />

            <Text style={styles.inputLabel}>Price *</Text>
            <TextInput
              style={styles.input}
              value={formData.price}
              onChangeText={text => onFormChange({ ...formData, price: text })}
              placeholder="0.00"
              keyboardType="decimal-pad"
            />

            <Text style={styles.inputLabel}>SKU</Text>
            <TextInput
              style={styles.input}
              value={formData.sku}
              onChangeText={text => onFormChange({ ...formData, sku: text })}
              placeholder="Stock keeping unit"
              autoCapitalize="characters"
            />

            <Text style={styles.inputLabel}>Barcode</Text>
            <TextInput
              style={styles.input}
              value={formData.barcode}
              onChangeText={text => onFormChange({ ...formData, barcode: text })}
              placeholder="Barcode / UPC"
              keyboardType="number-pad"
            />

            <Text style={styles.inputLabel}>Stock Quantity</Text>
            <TextInput
              style={styles.input}
              value={formData.stock}
              onChangeText={text => onFormChange({ ...formData, stock: text })}
              placeholder="0"
              keyboardType="number-pad"
            />

            <Text style={styles.inputLabel}>Sizes (optional)</Text>
            <View style={styles.categorySelector}>
              {CLOTHING_SIZE_PRESETS.map(size => {
                const selected = formData.sizes?.includes(size) ?? false;
                return (
                  <TouchableOpacity
                    key={size}
                    style={[styles.categoryOption, selected && styles.categoryOptionSelected]}
                    onPress={() => toggleOption('sizes', size)}
                  >
                    <Text style={[styles.categoryOptionText, selected && styles.categoryOptionTextSelected]}>{size}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.inputLabel}>Colors (optional)</Text>
            <View style={styles.categorySelector}>
              {CLOTHING_COLOR_PRESETS.map(color => {
                const selected = formData.colors?.includes(color) ?? false;
                return (
                  <TouchableOpacity
                    key={color}
                    style={[styles.categoryOption, selected && styles.categoryOptionSelected]}
                    onPress={() => toggleOption('colors', color)}
                  >
                    <Text style={[styles.categoryOptionText, selected && styles.categoryOptionTextSelected]}>{color}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {(sizeCount > 0 || colorCount > 0) && <Text style={styles.productStock}>Generates {variantCount} size/color variant(s)</Text>}

            <Text style={styles.inputLabel}>Category</Text>
            <View style={styles.categorySelector}>
              <TouchableOpacity
                style={[styles.categoryOption, !formData.categoryId && styles.categoryOptionSelected]}
                onPress={() => onFormChange({ ...formData, categoryId: '' })}
              >
                <Text style={[styles.categoryOptionText, !formData.categoryId && styles.categoryOptionTextSelected]}>None</Text>
              </TouchableOpacity>
              {categories.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.categoryOption, formData.categoryId === cat.name && styles.categoryOptionSelected]}
                  onPress={() => onFormChange({ ...formData, categoryId: cat.name })}
                >
                  <Text style={[styles.categoryOptionText, formData.categoryId === cat.name && styles.categoryOptionTextSelected]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity onPress={() => setShowOptional(v => !v)} style={{ marginTop: 12 }}>
              <Text style={styles.inputLabel}>{showOptional ? '▼ Hide optional details' : '▶ Optional: Description & Image URL'}</Text>
            </TouchableOpacity>

            {showOptional && (
              <>
                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={formData.description}
                  onChangeText={text => onFormChange({ ...formData, description: text })}
                  placeholder="Product description"
                  multiline
                  numberOfLines={3}
                />

                <Text style={styles.inputLabel}>Image URL</Text>
                <TextInput
                  style={styles.input}
                  value={formData.imageUrl}
                  onChangeText={text => onFormChange({ ...formData, imageUrl: text })}
                  placeholder="https://example.com/image.jpg"
                  autoCapitalize="none"
                  keyboardType="url"
                />
              </>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.cancelButton]} onPress={onCancel}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.saveButton]} onPress={onSubmit}>
                <Text style={styles.saveButtonText}>{isEditing ? 'Update' : 'Create'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};
