using Dapper;
using NIOP_Monitoring.Models;
using System.Data;

namespace NIOP_Monitoring.Services
{
    public class TransferLineageService
    {
        private readonly IDbConnection _connection;

        public TransferLineageService(IDbConnection connection)
        {
            _connection = connection;
        }

        public async Task<LineagePage<TransferPathViewModel>> GetTransferLineage(LineagePageRequest page, CancellationToken ct)
        {
            // const string query = @"with page as (
            //                          select distinct t.Number
            //                          from Transfer t
            //                          inner join TransferStatus ts on ts.Id = t.TransferStatusId
            //                          inner join Center fc on t.FromCenterId = fc.Id
            //                          inner join Center tc on t.ToCenterId = tc.Id
            //                          inner join TransferDetail td on td.TransferId = t.Id
            //                          inner join Device d on td.DeviceId = d.Id
            //                          inner join DeviceType dt on d.DeviceTypeId = dt.Id
            //                          where (@Exact = 1 and CONVERT(nvarchar(30), t.Number) = @Search)
            //                             or (@Exact = 0 and (@Search = '' or CHARINDEX(@Search, CONCAT('Transfer #', t.Number, ' ', fc.Name, N' → ', tc.Name, ' . ', ts.Name) COLLATE Latin1_General_100_CI_AS) > 0))
            //                          order by t.Number
            //                          offset @Offset rows fetch next @FetchSize rows only
            //                          )
            //                          select t.Number as TransferNumber, ts.Name as TransferStatus, n.Value as Note, fc.Name as FromCenter, tc.Name as ToCenter,
            //                          d.SerialNumber as Device, dt.Name as DeviceType from Transfer t
            //                          inner join TransferStatus ts
            //                          on ts.Id = t.TransferStatusId
            //                          inner join Center fc
            //                          on t.FromCenterId = fc.Id
            //                          inner join Center tc
            //                          on t.ToCenterId = tc.Id
            //                          inner join TransferDetail td
            //                          on td.TransferId = t.Id
            //                          inner join Device d
            //                          on td.DeviceId = d.Id
            //                          inner join DeviceType dt
            //                          on d.DeviceTypeId = dt.Id
            //                          inner join page p on p.Number = t.Number
            //                          left join Note n
            //                          on n.Id = t.NoteId
            //                          order by t.Number";

            const string query = @"SELECT
                                    t.Number  AS TransferNumber,
                                    ts.Name   AS TransferStatus,
                                    n.Value   AS Note,
                                    fc.Name   AS FromCenter,
                                    tc.Name   AS ToCenter,
                                    dev.DeviceSerialsJson,
                                    dev.DeviceCount,
                                    dty.DeviceTypesJson
                                FROM dbo.Transfer t
                                LEFT JOIN dbo.TransferStatus ts ON ts.Id = t.TransferStatusId
                                LEFT JOIN dbo.Center         fc ON fc.Id = t.FromCenterId
                                LEFT JOIN dbo.Center         tc ON tc.Id = t.ToCenterId
                                LEFT JOIN dbo.Note           n  ON n.Id  = t.NoteId
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN d.SerialNumber IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(d.SerialNumber AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY d.SerialNumber), ']') AS DeviceSerialsJson,
                                        COUNT(*) AS DeviceCount
                                    FROM dbo.TransferDetail td
                                    JOIN dbo.Device d ON d.Id = td.DeviceId
                                    WHERE td.TransferId = t.Id
                                ) dev
                                OUTER APPLY (
                                    SELECT CONCAT('[', STRING_AGG(CASE WHEN x.TypeName IS NOT NULL THEN '""' + STRING_ESCAPE(CAST(x.TypeName AS NVARCHAR(MAX)), 'json') + '""' END, ',')
                                            WITHIN GROUP (ORDER BY x.TypeName), ']') AS DeviceTypesJson
                                    FROM (SELECT DISTINCT dt.Name AS TypeName
                                        FROM dbo.TransferDetail td
                                        JOIN dbo.Device d      ON d.Id  = td.DeviceId
                                        JOIN dbo.DeviceType dt ON dt.Id = d.DeviceTypeId
                                        WHERE td.TransferId = t.Id) x
                                ) dty
                                WHERE (@Exact = 1 AND CONVERT(nvarchar(30), t.Number) = @Search)
                                   OR (@Exact = 0 AND (@Search = '' OR CHARINDEX(@Search, CONCAT('Transfer #', t.Number, ' ', fc.Name, N' → ', tc.Name, ' . ', ts.Name) COLLATE Latin1_General_100_CI_AS) > 0))
                                ORDER BY t.Number, t.Id
                                OFFSET @Offset ROWS FETCH NEXT @FetchSize ROWS ONLY";

            var result = await _connection.QueryAsync<TransferPathViewModel>(new CommandDefinition(query, page, cancellationToken: ct));
            return LineagePage<TransferPathViewModel>.From(result);
        }
    }
}
