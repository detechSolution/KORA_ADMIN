import { defineStore } from "pinia";

import type { ApiResponse } from "~/types/api";

import { getHttp } from "~/composables/use-api";
import { API_ENDPOINTS } from "~/config/constants";
import { appendSessionMedia } from "~/utils/session-media";

type AttendanceStatus = "attended" | "no_show" | "pending";

type SessionAttendanceRecord = {
  id: number;
  name: string;
  phone?: string | null;
  expectedQuantity?: number;
  bookingLineId?: number | null;
  attendanceStatus: AttendanceStatus;
};

type SessionAttendanceResponse = {
  data: SessionAttendanceRecord[];
  summary?: { attendedCount: number; bookedCount: number };
};

export const useSessionsStore = defineStore("sessions", () => {
  const http = getHttp();

  // State
  const loading = ref(false);
  const uploadProgress = ref<number | null>(null);
  const sessions = ref<ApiResponse<any>>({
    data: [],
    meta: {
      page: 1,
      limit: 10,
      total: 0,
    },
  });
  const sessionAttendance = ref<SessionAttendanceResponse>({
    data: [],
  });
  const memberOrPassUser = ref<any>({
    data: [],
    meta: {},
  });
  const sessionToCopy = ref<any>(null);

  // Actions
  const getSessions = async (params: Record<string, any>): Promise<void> => {
    try {
      const qs = buildQueryString(params);
      const res = await http.get(`${API_ENDPOINTS.SESSION.GET_LIST}?${qs}`) as ApiResponse<any>;
      sessions.value = res;
    }
    catch (error: unknown) {
      console.error(error, "Get Sessions Error");
      throw error;
    }
  };

  const createSession = async (payload: {
    sessionName: string;
    bannerImage?: File | string | null;
    bannerVideo?: File | string | null;
    sessionDescription: string;
    sessionType: string;
    instructorId?: number | null;
    venue: string;
    locationType: "at_kora" | "external";
    capacity: number;
    date: [];
    startTime: string;
    endTime: string;
    price: number;
    isFreeSession: boolean;
  }): Promise<void> => {
    try {
      const formData = new FormData();
      formData.append("name", payload.sessionName);
      formData.append("type", payload.sessionType);
      formData.append("description", payload.sessionDescription);
      if (payload.instructorId !== undefined && payload.instructorId !== null) {
        formData.append("instructorId", String(payload.instructorId));
      }
      formData.append("venue", payload.venue);
      formData.append("venueType", payload.locationType);
      formData.append("dates", payload.date.join(","));
      formData.append("startTime", payload.startTime);
      formData.append("endTime", payload.endTime);
      formData.append("capacity", String(payload.capacity));
      formData.append("isFree", String(payload.isFreeSession));
      formData.append("price", String(payload.price));
      appendSessionMedia(formData, "file", payload.bannerImage);
      appendSessionMedia(formData, "video", payload.bannerVideo);

      await http.post(API_ENDPOINTS.SESSION.CREATE, formData, undefined, (progress) => {
        uploadProgress.value = progress;
      });
    }
    catch (error: unknown) {
      console.error(error, "Create Session Error");
      throw error;
    }
    finally {
      uploadProgress.value = null;
    }
  };

  const updateSession = async (id: number, payload: any): Promise<void> => {
    try {
      const formData = new FormData();
      formData.append("name", payload.sessionName);
      formData.append("type", payload.sessionType);
      formData.append("description", payload.sessionDescription);
      formData.append("instructorId", String(payload.instructorId));
      formData.append("venue", payload.venue);
      formData.append("venueType", payload.locationType);
      formData.append("sessionDate", payload.date);
      formData.append("startTime", payload.startTime);
      formData.append("endTime", payload.endTime);
      formData.append("capacity", String(payload.capacity));
      formData.append("isFree", String(payload.isFreeSession));
      formData.append("price", String(payload.price));
      if (payload.instructorId === null) {
        formData.delete("instructorId");
      }
      appendSessionMedia(formData, "file", payload.bannerImage, true);
      appendSessionMedia(formData, "video", payload.bannerVideo, true);
      await http.patch(API_ENDPOINTS.SESSION.UPDATE(id), formData, undefined, (progress) => {
        uploadProgress.value = progress;
      });
    }
    catch (error: unknown) {
      console.error(error, "Update Session Error");
      throw error;
    }
    finally {
      uploadProgress.value = null;
    }
  };

  const getAttendance = async (sessionId: number): Promise<any> => {
    try {
      const endpoint = API_ENDPOINTS.SESSION.GET_ATTENDANCE_LIST(sessionId);
      const response = await http.get(endpoint) as SessionAttendanceResponse;
      sessionAttendance.value = response;
    }
    catch (error: unknown) {
      console.error(error, "Get Attendance Error");
      throw error;
    }
  };

  const saveAttendance = async (sessionId: number, items: { id: number; attendanceStatus: AttendanceStatus }[]): Promise<void> => {
    try {
      await http.post(`${API_ENDPOINTS.SESSION.SAVE_ATTENDANCE(sessionId)}`, { items });
    }
    catch (error: unknown) {
      console.error(error, "Save Attendance Error");
      throw error;
    }
  };

  type MembersResponse = {
    data: any[];
    meta: any;
  };

  const getMembers = async (
    id: number,
    params?: { q?: string },
  ): Promise<void> => {
    try {
      const query = buildQueryString(params ?? {});

      const endpoint = query
        ? `${API_ENDPOINTS.SESSION.GET_ATTENDANCE_CANDIDATES(id)}?${query}`
        : API_ENDPOINTS.SESSION.GET_ATTENDANCE_CANDIDATES(id);
      const response = await http.get(endpoint) as MembersResponse;
      memberOrPassUser.value = response;
    }
    catch (error: unknown) {
      console.error("Get Members Error:", error);
      throw error;
    }
  };

  const addMemberToSession = async (sessionId: number, payload: { memberId: number; userPassId: number }): Promise<void> => {
    try {
      await http.post(`${API_ENDPOINTS.SESSION.ADD_MEMBER(sessionId)}`, payload);
    }
    catch (error: unknown) {
      console.error(error, "Add Member Error");
      throw error;
    }
  };

  const cancelSession = async (id: number, reason?: string): Promise<void> => {
    try {
      await http.delete(API_ENDPOINTS.SESSION.DELETE(id), { reason: reason?.trim() || undefined });
    }
    catch (error: unknown) {
      console.error(error, "Cancel Session Error");
      throw error;
    }
  };

  return {
    loading,
    uploadProgress,
    sessions,
    sessionToCopy,
    sessionAttendance,
    memberOrPassUser,
    getSessions,
    createSession,
    updateSession,
    getAttendance,
    saveAttendance,
    getMembers,
    addMemberToSession,
    cancelSession,
  };
});
