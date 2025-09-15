import React, { useState, useEffect } from 'react';
import { Users, Clock, CheckCircle, XCircle, RefreshCw, Eye } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import { Navigate, Link, useNavigate } from 'react-router-dom';

interface Member {
  id: string;
  company_name: string;
  contact_person: string;
  email: string;
  mobile: string;
  district: string;
  city: string;
  status: string;
  created_at: string;
  expiry_date: string | null;
  membership_id: string | null;
  approved_at: string | null;
}

export default function AdminDashboard() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const { addToast } = useToast();

  useEffect(() => {
    if (!authLoading && isAdmin) {
      fetchMembers();
    }
  }, [authLoading, isAdmin]);

  const fetchMembers = async () => {
    try {
      const { data, error } = await supabase
        .from('members')
        .select('id, company_name, contact_person, email, mobile, district, city, status, created_at, expiry_date, membership_id, approved_at')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMembers(data || []);
    } catch (error) {
      addToast('Failed to load members', 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateMemberStatus = async (memberId: string, status: string) => {
    try {
      const updates: any = { status };
      
      const { data: member, error: memberError } = await supabase
        .from('members')
        .select('*')
        .eq('id', memberId)
        .single();

      if (memberError) throw memberError;
      
      if (status === 'approved') {
        // Generate unique membership ID using database function
        const { data: membershipIdResult } = await supabase.rpc('generate_membership_id');
        updates.membership_id = membershipIdResult;
        
        const expiryDate = new Date();
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);
        updates.expiry_date = expiryDate.toISOString();
        updates.approved_at = new Date().toISOString();
        
        // Create certificate
        const { error: certError } = await supabase.functions.invoke('generate-certificate', {
          body: {
            member_id: memberId,
            certificate_number: updates.membership_id,
            valid_until: updates.expiry_date
          }
        });
        
        if (certError) {
          console.error('Certificate generation failed:', certError);
          // Don't fail the approval if certificate fails
        }
      }

      const { error } = await supabase
        .from('members')
        .update(updates)
        .eq('id', memberId);

      if (error) throw error;

      if (status === 'approved') {
        await sendApprovalEmail({
          ...member,
          membership_id: updates.membership_id,
          expiry_date: updates.expiry_date,
          approved_at: updates.approved_at
        });
      } else if (status === 'rejected') {
        await sendRejectionEmail(member);
      }

      addToast(
        `Member ${status === 'approved' ? 'approved' : 'rejected'} successfully`,
        'success'
      );
      
      fetchMembers();
    } catch (error: any) {
      console.error('Status update error:', error);
      addToast(`Failed to update member status: ${error.message}`, 'error');
    }
  };

  const sendApprovalEmail = async (member: any) => {
    try {
      const subject = 'KMDA Membership Approved - Welcome!';
      const expiryDate = new Date(member.expiry_date);
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #047857; text-align: center;">Congratulations!</h1>
          <p style="font-size: 16px; line-height: 1.6;">Hello <strong>${member.contact_person}</strong>,</p>
          <p>Your KMDA membership application has been successfully approved!</p>
          <p>Welcome to the Kerala Medical Distributors Association family.</p>
          
          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <h2 style="color: #047857; margin-top: 0;">Your Membership Details</h2>
            <p><strong>Member ID:</strong> ${member.membership_id}</p>
            <p><strong>Company:</strong> ${member.company_name}</p>
            <p><strong>Valid Until:</strong> ${expiryDate.toLocaleDateString('en-IN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })}</p>
          </div>
          
          <p>You can now access your member profile and download your digital certificate from the member portal.</p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${window.location.origin}/member/profile" style="background: #047857; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Access Member Portal</a>
          </div>
          
          <p style="font-size: 14px; color: #666;">
            Best regards,<br>
            KMDA Administration Team
          </p>
        </div>
      `;

      const { error } = await supabase.functions.invoke('send-email', {
        body: { to: member.email, subject, html },
      });

      if (error) throw error;
      addToast('Approval email sent successfully.', 'success');
    } catch (error: any) {
      console.error('Approval email error:', error);
      addToast('Member approved, but failed to send email notification.', 'warning');
    }
  };

  const sendRejectionEmail = async (member: any) => {
    try {
      const subject = 'KMDA Membership Application Status';
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h1 style="color: #dc2626; text-align: center;">Application Status Update</h1>
          <p style="font-size: 16px; line-height: 1.6;">Dear <strong>${member.contact_person}</strong>,</p>
          <p>Thank you for applying to become a member of the Kerala Medical Distributors Association (KMDA).</p>
          
          <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 20px; margin: 20px 0;">
            <p style="color: #dc2626; margin: 0 0 10px 0; font-weight: 500;">
              After careful review, we regret to inform you that your membership application could not be approved at this time.
            </p>
            <p style="margin: 0; line-height: 1.6;">
              This decision was made based on our membership criteria and the information provided in your application.
            </p>
          </div>
          
          <p>If you have any questions about this decision or would like to discuss your application further, please don't hesitate to contact us.</p>
          
          <p style="font-size: 14px; color: #666;">
            Thank you for your interest in KMDA.<br>
            KMDA Administration Team
          </p>
        </div>
      `;

      const { error } = await supabase.functions.invoke('send-email', {
        body: { to: member.email, subject, html },
      });

      if (error) throw error;
      addToast('Rejection email sent.', 'info');
    } catch (error: any) {
      console.error('Rejection email error:', error);
      addToast('Member rejected, but failed to send email notification.', 'warning');
    }
  };

  const renewMembership = async (memberId: string) => {
    try {
      // First create a renewal payment record
      const renewalAmount = 500; // Membership renewal fee
      const gatewayCharges = renewalAmount * 0.02;
      const totalAmount = renewalAmount + gatewayCharges;
      
      const { data: paymentData, error: paymentError } = await supabase
        .from('payments')
        .insert({
          member_id: memberId,
          amount: totalAmount,
          membership_fee: renewalAmount,
          gateway_charges: gatewayCharges,
          donation_amount: 0,
          status: 'pending',
          payment_type: 'renewal'
        })
        .select('id')
        .single();

      if (paymentError) throw paymentError;

      // Generate new membership ID for renewal
      const { data: newMembershipId } = await supabase.rpc('generate_membership_id');
      
      const newExpiryDate = new Date();
      newExpiryDate.setFullYear(newExpiryDate.getFullYear() + 1);
      
      const { error: memberError } = await supabase
        .from('members')
        .update({
          expiry_date: newExpiryDate.toISOString(),
          status: 'approved',
          approved_at: new Date().toISOString(),
          membership_id: newMembershipId
        })
        .eq('id', memberId);

      if (memberError) throw memberError;

      // Create new certificate for renewal
      const { error: certError } = await supabase.functions.invoke('generate-certificate', {
        body: {
          member_id: memberId,
          certificate_number: newMembershipId,
          valid_until: newExpiryDate.toISOString()
        }
      });

      if (certError) {
        console.error('Certificate generation failed for renewal:', certError);
      }

      addToast('Membership renewed successfully! Please process the renewal payment.', 'success');
      
      // Navigate to payment page for renewal
      const memberDetails = members.find(m => m.id === memberId);
      if (memberDetails) {
        const renewalPaymentData = {
          memberId: memberId,
          amount: totalAmount,
          membershipFee: renewalAmount,
          gatewayCharges: gatewayCharges,
          donationAmount: 0,
          companyName: memberDetails.company_name,
          contactPerson: memberDetails.contact_person,
          email: memberDetails.email,
          mobile: memberDetails.mobile,
          isRenewal: true
        };
        
        sessionStorage.setItem('paymentData', JSON.stringify(renewalPaymentData));
        navigate('/payment/razorpay', { state: renewalPaymentData });
      } else {
        fetchMembers();
      }
      
    } catch (error: any) {
      console.error('Renewal error:', error);
      addToast(`Failed to initiate renewal: ${error.message}`, 'error');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-700"></div>
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const filteredMembers = members.filter(member => {
    if (filter === 'all') return true;
    if (filter === 'pending') {
      return member.status === 'pending';
    }
    if (filter === 'expired') {
      if (!member.expiry_date) return false;
      return new Date(member.expiry_date) < new Date() && member.status === 'approved';
    }
    return member.status === filter;
  });

  const stats = {
    total: members.length,
    pending: members.filter(m => m.status === 'pending').length,
    approved: members.filter(m => m.status === 'approved').length,
    rejected: members.filter(m => m.status === 'rejected').length,
    expired: members.filter(m => m.expiry_date && new Date(m.expiry_date) < new Date()).length,
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Admin Dashboard
          </h1>
          <p className="text-gray-600">
            Manage KMDA membership applications and renewals
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Users className="h-6 w-6 text-blue-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Members</p>
                <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Clock className="h-6 w-6 text-yellow-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-2xl font-bold text-gray-900">{stats.pending}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 bg-red-100 rounded-lg">
                <XCircle className="h-6 w-6 text-red-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Rejected</p>
                <p className="text-2xl font-bold text-gray-900">{stats.rejected}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle className="h-6 w-6 text-green-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Approved</p>
                <p className="text-2xl font-bold text-gray-900">{stats.approved}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
            <div className="flex items-center">
              <div className="p-2 bg-red-100 rounded-lg">
                <XCircle className="h-6 w-6 text-red-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Expired</p>
                <p className="text-2xl font-bold text-gray-900">{stats.expired}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="flex border-b border-gray-200 overflow-x-auto">
            {[
              { key: 'all', label: 'All Members' },
              { key: 'pending', label: 'Pending' },
              { key: 'approved', label: 'Approved' },
              { key: 'rejected', label: 'Rejected' },
              { key: 'expired', label: 'Expired' },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-6 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  filter === tab.key
                    ? 'text-emerald-700 border-b-2 border-emerald-700'
                    : 'text-gray-600 hover:text-emerald-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Members Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-700 mx-auto"></div>
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Company
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Contact
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Location
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredMembers.map(member => (
                    <tr key={member.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {member.company_name}
                          </div>
                          {member.membership_id && (
                            <div className="text-xs text-gray-500">
                              ID: {member.membership_id}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{member.email}</div>
                        <div className="text-sm text-gray-500">{member.mobile}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{member.district}</div>
                        <div className="text-sm text-gray-500">{member.city}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          member.status === 'approved' ? 'bg-green-100 text-green-800' :
                          member.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          member.status === 'rejected' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                        </span>
                        {member.expiry_date && (
                          <div className="text-xs text-gray-500 mt-1">
                            Expires: {new Date(member.expiry_date).toLocaleDateString('en-IN')}
                          </div>
                        )}
                        {member.approved_at && (
                          <div className="text-xs text-gray-500 mt-1">
                            Approved: {new Date(member.approved_at).toLocaleDateString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex space-x-2">
                          <Link
                            to={`/admin/member/${member.id}`}
                            className="flex items-center space-x-1 text-blue-600 hover:text-blue-900 text-sm font-medium"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View</span>
                          </Link>
                          {member.status === 'pending' && (
                            <>
                              <button
                                onClick={() => updateMemberStatus(member.id, 'approved')}
                                className="text-green-600 hover:text-green-900 text-sm font-medium"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => updateMemberStatus(member.id, 'rejected')}
                                className="text-red-600 hover:text-red-900 text-sm font-medium"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {(member.status === 'approved' && member.expiry_date && new Date(member.expiry_date) < new Date()) && (
                            <button
                              onClick={() => renewMembership(member.id)}
                              className="flex items-center space-x-1 text-emerald-600 hover:text-emerald-900 text-sm font-medium"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Renew</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
