module arbiter (
    input  wire       clk,
    input  wire       rst,
    input  wire [3:0] req,
    output reg  [3:0] grant
);
    reg [1:0] last;
    reg [3:0] ng;
    reg [1:0] nl;
    reg       found;
    reg [1:0] idx;
    integer   i;
    always @* begin
        ng = 4'b0000; nl = last; found = 1'b0; idx = 2'd0;
        for (i = 1; i <= 4; i = i + 1) begin
            idx = last + i[1:0];
            if (!found && req[idx]) begin
                ng[idx] = 1'b1; nl = idx; found = 1'b1;
            end
        end
    end
    always @(posedge clk) begin
        if (rst) begin
            grant <= 4'b0000;
            last  <= 2'd3;
        end else begin
            grant <= ng;
            last  <= nl;
        end
    end
endmodule
