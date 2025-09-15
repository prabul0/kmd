import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useToast } from '../contexts/ToastContext';

interface FormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  dateOfBirth: string;
  membershipType: string;
  profileImage?: File | null;
}

const MemberRegistration: React.FC = () => {
  console.log('MemberRegistration component loaded with correct supabase import');
  
  const [form, setForm] = useState<FormData>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    dateOfBirth: '',
    membershipType: 'regular',
    profileImage: null,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [emailExists, setEmailExists] = useState(false);
  const { addToast } = useToast();

  const validateForm = async () => {
    const errors: string[] = [];

    // Basic validation
    if (!form.firstName.trim()) errors.push('First name is required');
    if (!form.lastName.trim()) errors.push('Last name is required');
    if (!form.email.trim()) errors.push('Email is required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.push('Invalid email format');
    if (!form.phone.trim()) errors.push('Phone is required');
    if (!form.address.trim()) errors.push('Address is required');
    if (!form.dateOfBirth) errors.push('Date of birth is required');
    if (!form.membershipType) errors.push('Membership type is required');

    if (errors.length > 0) {
      errors.forEach(error => addToast(error, 'error'));
      return false;
    }

    // Check for existing email
    try {
      console.log('Checking email uniqueness for:', form.email);
      const { data: existingUser, error } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', form.email)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
        addToast(`Exception while checking for existing email: ${error.message}`, 'error');
        return false;
      }

      if (existingUser) {
        addToast('Email already registered', 'error');
        setEmailExists(true);
        return false;
      }

      setEmailExists(false);
      return true;
    } catch (error) {
      console.error('Email check error:', error);
      addToast(`Exception while checking for existing email: ${error}`, 'error');
      return false;
    }
  };

  const uploadFile = async (file: File): Promise<string | null> => {
    try {
      console.log(`Uploading file: ${file.name}`);
      addToast(`Uploading file: ${file.name}`, 'info');

      // Create unique filename
      const fileName = `${form.email.replace('@', '_').replace('.', '_')}/${Date.now()}.${file.name.split('.').pop()}`;
      
      const { data, error } = await supabase.storage
        .from('profile_images')
        .upload(fileName, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (error) {
        throw error;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('profile_images')
        .getPublicUrl(fileName);

      addToast('File uploaded successfully', 'success');
      return publicUrl;
    } catch (error) {
      console.error('Upload error:', error);
      addToast(`Complete upload error: ${error}`, 'error');
      throw new Error(`File upload failed: ${error}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Validate form
      const isValid = await validateForm();
      if (!isValid) {
        setIsLoading(false);
        return;
      }

      let profileImageUrl = null;
      if (form.profileImage) {
        profileImageUrl = await uploadFile(form.profileImage);
      }

      // Insert into profiles table
      const { data: newUser, error: insertError } = await supabase
        .from('profiles')
        .insert([{
          first_name: form.firstName,
          last_name: form.lastName,
          email: form.email,
          phone: form.phone,
          address: form.address,
          date_of_birth: form.dateOfBirth,
          membership_type: form.membershipType,
          profile_image_url: profileImageUrl,
          is_active: true,
          created_at: new Date().toISOString(),
        }])
        .select()
        .single();

      if (insertError) {
        throw insertError;
      }

      addToast('Registration successful!', 'success');
      setForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        address: '',
        dateOfBirth: '',
        membershipType: 'regular',
        profileImage: null,
      });
      setEmailExists(false);

    } catch (error: any) {
      console.error('Registration error:', error);
      addToast(`Registration error: ${error.message}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setForm(prev => ({ ...prev, profileImage: e.target.files![0] }));
    }
  };

  return (
    <div className="max-w-md mx-auto mt-8 p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold mb-6 text-center">Member Registration</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">First Name *</label>
          <input
            type="text"
            value={form.firstName}
            onChange={(e) => setForm(prev => ({ ...prev, firstName: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Last Name *</label>
          <input
            type="text"
            value={form.lastName}
            onChange={(e) => setForm(prev => ({ ...prev, lastName: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Email *</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm(prev => ({ ...prev, email: e.target.value }))}
            className={`w-full p-2 border rounded-md focus:outline-none focus:ring-2 ${
              emailExists ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
            }`}
            required
          />
          {emailExists && <p className="text-red-500 text-sm mt-1">Email already registered</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Phone *</label>
          <input
            type="tel"
            value={form.phone}
            onChange={(e) => setForm(prev => ({ ...prev, phone: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Address *</label>
          <textarea
            value={form.address}
            onChange={(e) => setForm(prev => ({ ...prev, address: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows={3}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Date of Birth *</label>
          <input
            type="date"
            value={form.dateOfBirth}
            onChange={(e) => setForm(prev => ({ ...prev, dateOfBirth: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Membership Type *</label>
          <select
            value={form.membershipType}
            onChange={(e) => setForm(prev => ({ ...prev, membershipType: e.target.value }))}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          >
            <option value="regular">Regular</option>
            <option value="premium">Premium</option>
            <option value="lifetime">Lifetime</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Profile Image</label>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Registering...' : 'Register'}
        </button>
      </form>
    </div>
  );
};

export default MemberRegistration;
