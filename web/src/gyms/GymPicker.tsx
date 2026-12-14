import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { type Api, ApiError, type Gym, type NewGym } from "@/platform/api";
import { slugOf } from "@/platform/slugs";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { SearchField } from "@/ui/SearchField";
import {
  findGym,
  gymLabel,
  loadLastGym,
  saveLastGym,
  searchGyms,
  toWorkoutGym,
  useGymCatalog,
  useRegisterGym,
} from "./gyms";
import type { WorkoutGym } from "@/workout/workout";

interface Props {
  api: Api;
  onStart: (gym: WorkoutGym | null) => void;
  onCancel: () => void;
  // The landing's demo brings its own, instead of reading this phone's
  loadLast?: () => Promise<WorkoutGym | null>;
}

// The API refuses a name shorter than this
const MIN_NAME = 3;

// Opens on "Start workout", because where you are is known then and not worth a thought at
// the end. Every row starts the workout: picking the gym and starting are the same tap
export function GymPicker({ api, onStart, onCancel, loadLast = loadLastGym }: Props) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [last, setLast] = useState<WorkoutGym | null>(null);

  const { data, error, fetchStatus } = useGymCatalog(api);
  const gyms = data ?? [];
  const typed = query.trim();
  const results = searchGyms(gyms, query);

  useEffect(() => {
    void loadLast().then(setLast);
  }, [loadLast]);

  function start(gym: WorkoutGym | null) {
    if (gym) {
      void saveLastGym(gym);
    }
    onStart(gym);
  }

  if (adding) {
    return (
      <Sheet>
        <NewGymForm
          api={api}
          name={typed}
          gyms={gyms}
          onCreated={start}
          onCancel={() => setAdding(false)}
        />
      </Sheet>
    );
  }

  return (
    <Sheet>
      <div className="safe-x safe-top flex items-start justify-between gap-4 pb-3">
        <h2 className="text-2xl font-bold tracking-tight">Where are you training?</h2>
        <button type="button" onClick={onCancel} className="h-11 shrink-0 px-2 text-sm text-muted">
          Cancel
        </button>
      </div>

      <div className="safe-x pb-3">
        <SearchField
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search gyms"
          aria-label="Search gyms"
        />
      </div>

      {/* pt-1 leaves room for the "Last time" row's ring, which the scrolling list would clip */}
      <div className="safe-x min-h-0 flex-1 overflow-y-auto pt-1 pb-4">
        {/* The gym of the last workout, so training where you always train is one tap. It is
            hidden while searching, where it would just be a row out of order */}
        {last && typed === "" && (
          <Row
            title={last.name}
            subtitle="Last time"
            highlighted
            onSelect={() => start(last)}
          />
        )}

        {results.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {results
              .filter((gym) => !(last && typed === "" && gym.id === last.id))
              .map((gym) => (
                <li key={gym.id}>
                  <Row
                    title={gymLabel(gym)}
                    subtitle={gym.city}
                    onSelect={() => start(toWorkoutGym(gym))}
                  />
                </li>
              ))}
          </ul>
        ) : (
          <Empty gyms={gyms} error={error} paused={fetchStatus === "paused"} typed={typed} />
        )}
      </div>

      <div className="safe-x safe-bottom space-y-2 border-t border-line bg-raised pt-3">
        {/* Offered on the name alone: whether it is already there depends on the branch and
            city too, which are asked for on the next screen, and settled by the API's 409 */}
        {typed.length >= MIN_NAME && (
          <Button variant="accent" onClick={() => setAdding(true)}>
            + Add “{typed}”
          </Button>
        )}
        {/* Training at home, or somewhere not worth cataloguing, must not be a dead end */}
        <Button variant="secondary" onClick={() => start(null)}>
          Start without a gym
        </Button>
      </div>
    </Sheet>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  return <div className="fixed inset-0 z-10 flex h-dvh flex-col bg-surface">{children}</div>;
}

function Row({
  title,
  subtitle,
  highlighted = false,
  onSelect,
}: {
  title: string;
  subtitle: string;
  highlighted?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center gap-3 rounded-card border bg-raised p-3.5 text-left shadow-card ${
        highlighted ? "border-accent-ink ring-1 ring-accent-ink" : "border-line"
      }`}
    >
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-[14px] ${
          highlighted ? "bg-soft text-accent-ink" : "border border-line bg-surface text-muted"
        }`}
      >
        <Icon name="pin" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-bold">{title}</span>
        <span className="block truncate text-sm text-muted">{subtitle}</span>
      </span>
    </button>
  );
}

function Empty({
  gyms,
  error,
  paused,
  typed,
}: {
  gyms: Gym[];
  error: Error | null;
  paused: boolean;
  typed: string;
}) {
  if (gyms.length > 0) {
    return <Notice>No gym matches “{typed}”.</Notice>;
  }
  if (paused) {
    return (
      <Notice>
        Offline, and this phone has no copy of the gym list yet. Start without a gym and the
        workout is logged all the same.
      </Notice>
    );
  }
  return <Notice>{error ? error.message : "Loading gyms…"}</Notice>;
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 rounded-card border border-line bg-raised p-5 text-sm text-muted shadow-card">
      {children}
    </p>
  );
}

// A gym is a name, an optional branch and a city. The city is what tells two branches of the
// same chain apart, so the API requires it
function NewGymForm({
  api,
  name,
  gyms,
  onCreated,
  onCancel,
}: {
  api: Api;
  name: string;
  gyms: Gym[];
  onCreated: (gym: WorkoutGym) => void;
  onCancel: () => void;
}) {
  const register = useRegisterGym(api);
  const [branch, setBranch] = useState("");
  const [city, setCity] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const input: NewGym = {
    name,
    branch: branch.trim() === "" ? null : branch.trim(),
    city: city.trim(),
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (input.city === "" || sending) {
      return;
    }

    setSending(true);
    setFailure(null);
    try {
      onCreated(toWorkoutGym(await register(input)));
    } catch (thrown) {
      if (thrown instanceof ApiError && thrown.status === 409) {
        // Somebody else added it first, which is what the shared catalog is for
        const existing = findGym(gyms, input);
        onCreated(
          existing
            ? toWorkoutGym(existing)
            : { id: slugOf(input.name, input.branch, input.city), name: gymLabel(input) },
        );
      } else {
        // Either the API refused it or there is no signal. Neither is worth blocking a
        // workout over: the gym is optional, and starting without one is a tap away
        setFailure(
          thrown instanceof ApiError
            ? thrown.message
            : "No signal. Start without a gym and add this one later.",
        );
        setSending(false);
      }
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="safe-x safe-top flex items-start justify-between gap-4 pb-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Add to the catalog</p>
          <h2 className="truncate text-2xl font-bold tracking-tight">{name}</h2>
        </div>
        <button type="button" onClick={onCancel} className="h-11 shrink-0 px-2 text-sm text-muted">
          Back
        </button>
      </div>

      <div className="safe-x min-h-0 flex-1 space-y-4 overflow-y-auto pb-4">
        <Field
          label="Branch"
          hint="Optional, for a chain with more than one"
          value={branch}
          onChange={setBranch}
        />
        <Field label="City" hint="Required" value={city} onChange={setCity} />
        {failure && <p className="text-sm text-danger">{failure}</p>}
      </div>

      <div className="safe-x safe-bottom border-t border-line bg-raised pt-3">
        <Button type="submit" disabled={input.city === "" || sending}>
          {sending ? "Adding…" : "Add and start"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-muted">{label}</span>
      <span className="ml-2 text-xs text-muted">{hint}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoCapitalize="words"
        autoCorrect="off"
        enterKeyHint="next"
        className="mt-1 h-14 w-full rounded-[14px] border border-line bg-raised px-4 text-base outline-none focus:border-accent-ink"
      />
    </label>
  );
}
