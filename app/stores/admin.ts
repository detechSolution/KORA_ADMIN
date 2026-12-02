import { defineStore } from "pinia";
import { ref } from "vue";

import type {
  Admin,
  AdminRole,
  RolesCatalog,
  UpdateAdminPayload,
} from "~/types/admin";
import type { ApiResponse } from "~/types/api";

import { getHttp } from "~/composables/use-api";
import { API_ENDPOINTS } from "~/config/constants";
import { buildQueryString } from "~/utils/common";

export const useAdminStore = defineStore("admin", () => {
  const http = getHttp();
  const roles = ref<AdminRole[]>([]);

  const rolesCatalog = ref<RolesCatalog>({});

  const admins = ref<{
    data: Admin[];
    pagination: {
      page: number;
      itemsPerPage: number;
      total: number;
    };
  }>({
    data: [],
    pagination: {
      page: 1,
      itemsPerPage: 10,
      total: 0,
    },
  });

  const fetchRoles = async (): Promise<void> => {
    try {
      const response = await http.get(API_ENDPOINTS.SYSTEM_ADMIN.ROLES.GET_ROLES) as any;
      roles.value = response?.data || [];
    }
    catch (error) {
      console.error("Failed to fetch roles:", error);
      throw error;
    }
  };

  const fetchRolesCatalog = async (): Promise<void> => {
    try {
      const response: unknown = await http.get(API_ENDPOINTS.SYSTEM_ADMIN.ROLES.GET_ROLES_CATALOG, {});
      const payload =
        response && typeof response === "object" && "data" in response
          ? response.data
          : response;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        rolesCatalog.value = {};
        return;
      }

      rolesCatalog.value = Object.fromEntries(
        Object.entries(payload).filter(
          (entry): entry is [string, string[]] =>
            Array.isArray(entry[1]) && entry[1].every(value => typeof value === "string"),
        ),
      );
    }
    catch (error) {
      console.error("Failed to fetch roles catalog:", error);
      throw error;
    }
  };
  const updateRole = async (id: number, payload: { name: string; description: string; permissions: string[]; isActive: boolean }): Promise<void> => {
    try {
      await http.patch(API_ENDPOINTS.SYSTEM_ADMIN.ROLES.UPDATE_MODULES(id), payload);
    }
    catch (error) {
      console.error("Failed to update role:", error);
      throw error;
    }
  };

  const createRole = async (payload: { name: string; description: string; permissions: string[] }): Promise<void> => {
    try {
      await http.post(API_ENDPOINTS.SYSTEM_ADMIN.ROLES.CREATE_ROLE, payload);
    }
    catch (error) {
      console.error("Failed to create role:", error);
      throw error;
    }
  };

  const fetchAdmins = async (payload: Record<string, any>): Promise<void> => {
    const qs = buildQueryString(payload);

    try {
      const response = await http.get(`${API_ENDPOINTS.SYSTEM_ADMIN.ADMINS.GET_ADMINS}?${qs}`) as ApiResponse;

      admins.value = {
        data: (response?.data || []) as Admin[],
        pagination: {
          page: response.meta.page,
          itemsPerPage: response.meta.limit,
          total: Number(response?.meta?.total) || 0,
        },
      };
    }
    catch (error) {
      console.error("Failed to fetch admins:", error);
      throw error;
    }
  };

  const createAdmin = async (payload: { fullName: string; phoneNumber: string; email: string; adminRoleId: string; isActive: boolean }): Promise<void> => {
    try {
      await http.post(API_ENDPOINTS.SYSTEM_ADMIN.ADMINS.CREATE_ADMIN, payload);
    }
    catch (error) {
      console.error("Failed to create admin:", error);
      throw error;
    }
  };

  const updateAdmin = async (payload: UpdateAdminPayload): Promise<void> => {
    try {
      const { admin_id, ...data } = payload;
      await http.patch(API_ENDPOINTS.SYSTEM_ADMIN.ADMINS.UPDATE(admin_id), data);
    }
    catch (error) {
      console.error("Failed to update admin:", error);
      throw error;
    }
  };

  const assignMembership = async (
    adminId: number,
    payload: {
      membershipPlanOptionId: number;
      subscriptionStartDate: string;
      paymentMethod: string;
    },
  ): Promise<void> => {
    try {
      await http.post(
        API_ENDPOINTS.SYSTEM_ADMIN.ADMINS.ASSIGN_MEMBERSHIP(adminId),
        payload,
      );
    }
    catch (error) {
      console.error("Failed to assign membership to admin:", error);
      throw error;
    }
  };

  return {
    roles,
    rolesCatalog,
    admins,
    fetchRoles,
    fetchRolesCatalog,
    createRole,
    updateRole,
    fetchAdmins,
    createAdmin,
    updateAdmin,
    assignMembership,
  };
});
