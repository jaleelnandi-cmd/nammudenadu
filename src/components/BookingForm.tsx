"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  Textarea,
  buttonClass,
} from "@/components/ui";
import type { CategoryMeta } from "@/lib/categories";
import {
  apiFetch,
  getCustomerProfile,
  saveBookingId,
  saveCustomerProfile,
} from "@/lib/client";
import type { BookingDTO, TownDTO } from "@/lib/types";
import { normalizeMobile } from "@/lib/validation";

type Errors = Partial<Record<"pickup" | "drop" | "scheduledAt" | "mobile", string>>;

/** Local "YYYY-MM-DDTHH:mm" string for <input type="datetime-local"> min value. */
function localDateTimeValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function BookingForm({
  category,
  towns = [],
  initialTownId = null,
}: {
  category: CategoryMeta;
  towns?: TownDTO[];
  initialTownId?: number | null;
}) {
  const [townId, setTownId] = useState<string>(
    initialTownId ? String(initialTownId) : "",
  );
  const [pickup, setPickup] = useState("");
  const [drop, setDrop] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [scheduledAt, setScheduledAt] = useState("");
  const [notes, setNotes] = useState("");
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");

  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<BookingDTO | null>(null);

  // Pre-fill the customer's details from the last booking on this device.
  useEffect(() => {
    const profile = getCustomerProfile();
    setMobile(profile.mobile);
    setName(profile.name);
  }, []);

  function validate(): Errors {
    const next: Errors = {};
    if (pickup.trim().length < 2) next.pickup = "Please enter the pickup location";
    if (drop.trim().length < 2) next.drop = "Please enter the drop location";
    if (when === "later") {
      if (!scheduledAt) next.scheduledAt = "Please select a date & time";
      else if (new Date(scheduledAt).getTime() < Date.now() - 60_000) {
        next.scheduledAt = "The selected time is in the past";
      }
    }
    if (!normalizeMobile(mobile)) next.mobile = "Enter a valid 10-digit mobile number";
    return next;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const { booking } = await apiFetch<{ booking: BookingDTO }>("/api/bookings", {
        method: "POST",
        json: {
          category: category.slug,
          townId: townId ? Number(townId) : null,
          pickupLocation: pickup.trim(),
          dropLocation: drop.trim(),
          isNow: when === "now",
          scheduledAt: when === "later" ? new Date(scheduledAt).toISOString() : null,
          notes: notes.trim() || null,
          customerMobile: mobile,
          customerName: name.trim() || null,
        },
      });
      // Persist the reference on this device (AsyncStorage equivalent).
      saveBookingId(booking.id);
      saveCustomerProfile({ mobile: normalizeMobile(mobile) ?? mobile, name: name.trim() });
      setCreated(booking);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not send your request");
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <Card className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
          ✅
        </div>
        <h2 className="mt-3 text-xl font-extrabold text-slate-900">Request sent!</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your booking reference is{" "}
          <span className="font-mono font-bold text-slate-900">#{created.ref}</span>
        </p>
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          All active <strong>{category.name}</strong> drivers
          {created.townName ? ` in ${created.townName}` : ""} can now see your request. As soon as
          one accepts, their name, vehicle number and phone number will appear in My Bookings.
        </p>
        <div className="mt-5 grid gap-2">
          <Link href="/my-bookings" className={buttonClass("primary", "lg")}>
            Track in My Bookings
          </Link>
          <button
            type="button"
            onClick={() => {
              setCreated(null);
              setPickup("");
              setDrop("");
              setNotes("");
              setWhen("now");
              setScheduledAt("");
            }}
            className={buttonClass("outline", "md")}
          >
            Book another {category.name.toLowerCase()}
          </button>
          <Link href="/nattu-vandi" className={buttonClass("ghost", "md")}>
            Back to Nattu Vandi
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {towns.length > 0 ? (
        <Field label="Town / Village · പ്രദേശം" hint="Select the area where you need pickup">
          <Select value={townId} onChange={(e) => setTownId(e.target.value)}>
            <option value="">All Towns / Any nearby driver</option>
            {towns.map((t) => (
              <option key={t.id} value={String(t.id)}>
                📍 {t.name} ({t.nameMl})
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Pickup Location" required error={errors.pickup}>
        <Input
          value={pickup}
          onChange={(e) => setPickup(e.target.value)}
          placeholder="e.g. Near Panchayat Office, Market Junction"
          autoComplete="off"
          maxLength={300}
        />
      </Field>

      <Field label="Drop Location" required error={errors.drop}>
        <Input
          value={drop}
          onChange={(e) => setDrop(e.target.value)}
          placeholder="e.g. Taluk Hospital, Railway Station"
          autoComplete="off"
          maxLength={300}
        />
      </Field>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-slate-700">
          When do you need it? <span className="text-rose-600">*</span>
        </span>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          {(
            [
              { key: "now", label: "🚀 Now" },
              { key: "later", label: "📅 Select Date & Time" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setWhen(opt.key)}
              className={`h-11 rounded-lg text-sm font-semibold transition ${
                when === opt.key
                  ? "bg-white text-emerald-800 shadow"
                  : "text-slate-600 hover:text-slate-800"
              }`}
              aria-pressed={when === opt.key}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {when === "later" ? (
          <div className="mt-2">
            <Input
              type="datetime-local"
              value={scheduledAt}
              min={localDateTimeValue(new Date())}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
            {errors.scheduledAt ? (
              <span className="mt-1 block text-xs font-medium text-rose-600">
                {errors.scheduledAt}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <Field label="Load / Trip Notes" hint={category.loadHint}>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder={category.loadHint}
          maxLength={1000}
        />
      </Field>

      <Field
        label="Your Mobile Number"
        required
        error={errors.mobile}
        hint="The driver will call you on this number"
      >
        <Input
          type="tel"
          inputMode="numeric"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="10-digit mobile number"
          autoComplete="tel"
          maxLength={15}
        />
      </Field>

      <Field label="Your Name">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          autoComplete="name"
          maxLength={120}
        />
      </Field>

      {submitError ? <Alert kind="error">{submitError}</Alert> : null}

      <Button type="submit" size="lg" loading={submitting} className="w-full">
        {submitting ? "Sending request…" : `Request a ${category.name}`}
      </Button>
      <p className="text-center text-xs text-slate-500">
        No login required. Your request goes live to all active {category.name.toLowerCase()}{" "}
        drivers.
      </p>
    </form>
  );
}
