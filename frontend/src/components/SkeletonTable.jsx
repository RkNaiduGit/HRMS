/**
 * Skeleton loading shimmer rows to replace bare "Loading..." text in tables.
 * Usage: <SkeletonTable cols={7} rows={5} />
 */
export default function SkeletonTable({ cols = 5, rows = 6 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, ri) => (
        <tr key={ri} className="skeleton-row">
          {Array.from({ length: cols }).map((_, ci) => (
            <td key={ci}>
              <div
                className="skeleton-cell"
                style={{ width: ci === 0 ? '60px' : ci === 1 ? '140px' : ci % 3 === 0 ? '80px' : '110px' }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
