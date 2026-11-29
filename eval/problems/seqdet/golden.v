module seqdet (
    input  wire clk,
    input  wire rst,
    input  wire valid,
    input  wire din,
    output reg  detect
);
    reg [2:0] sr;
    always @(posedge clk) begin
        if (rst) begin
            sr <= 3'b000;
            detect <= 1'b0;
        end else if (valid) begin
            sr <= {sr[1:0], din};
            detect <= ({sr, din} == 4'b1011);
        end else begin
            detect <= 1'b0;
        end
    end
endmodule
