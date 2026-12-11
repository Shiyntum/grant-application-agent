import type { LanguageCode, UserRole } from '../types';

export interface RolePermissions {
  canManageTeamAndBilling: boolean;
  canEditOrgSettings: boolean;
  canGenerateProposals: boolean;
  canUploadVault: boolean;
  canSubmitPortals: boolean;
  canCritiqueOnly: boolean;
}

export function getPermissionsForRole(role: UserRole): RolePermissions {
  switch (role) {
    case 'Owner':
      return {
        canManageTeamAndBilling: true,
        canEditOrgSettings: true,
        canGenerateProposals: true,
        canUploadVault: true,
        canSubmitPortals: true,
        canCritiqueOnly: false,
      };
    case 'Grant Manager':
      return {
        canManageTeamAndBilling: true,
        canEditOrgSettings: true,
        canGenerateProposals: true,
        canUploadVault: true,
        canSubmitPortals: true,
        canCritiqueOnly: false,
      };
    case 'Program Director':
      return {
        canManageTeamAndBilling: false,
        canEditOrgSettings: false,
        canGenerateProposals: true,
        canUploadVault: true,
        canSubmitPortals: true,
        canCritiqueOnly: false,
      };
    case 'Reviewer':
    default:
      return {
        canManageTeamAndBilling: false,
        canEditOrgSettings: false,
        canGenerateProposals: false,
        canUploadVault: false,
        canSubmitPortals: false,
        canCritiqueOnly: true,
      };
  }
}

export function getLocalizedRoleName(role: UserRole, lang: LanguageCode): string {
  if (lang === 'en') return role;
  switch (role) {
    case 'Owner':
      return 'Propriétaire';
    case 'Grant Manager':
      return 'Responsable Subventions';
    case 'Program Director':
      return 'Directeur de Programme';
    case 'Reviewer':
      return 'Évaluateur';
    default:
      return role;
  }
}
